#!/usr/bin/env bash
# Build the image locally for the server's CPU, ship it over SSH and restart.
# Usage: deploy/oci/deploy.sh [ssh-host]      (default host alias: OCI_AMD_1)
set -euo pipefail
HOST="${1:-OCI_AMD_1}"
REMOTE_DIR="spotter-takehome"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ARCH="$(ssh "$HOST" uname -m)"
case "$ARCH" in x86_64) PLATFORM=linux/amd64 ;; aarch64) PLATFORM=linux/arm64 ;; *) echo "unknown arch $ARCH"; exit 1 ;; esac

echo "==> Building image for $PLATFORM"
docker buildx build --platform "$PLATFORM" -t weather-aware-truck-routing:latest --load "$ROOT"

echo "==> Shipping image to $HOST"
docker save weather-aware-truck-routing:latest | gzip | ssh "$HOST" "docker load"

echo "==> Syncing compose file"
ssh "$HOST" "mkdir -p ~/$REMOTE_DIR"
scp "$ROOT/deploy/oci/compose.yaml" "$HOST:$REMOTE_DIR/compose.yaml"
ssh "$HOST" "cd ~/$REMOTE_DIR && test -f .env || { echo 'DJANGO_SECRET_KEY='\$(head -c 32 /dev/urandom | base64 | tr -d '/+=') > .env; chmod 600 .env; }"

echo "==> Starting"
ssh "$HOST" "cd ~/$REMOTE_DIR && docker compose up -d && docker image prune -f >/dev/null"
sleep 8
ssh "$HOST" "cd ~/$REMOTE_DIR && docker compose ps && docker compose logs tunnel 2>&1 | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1"
