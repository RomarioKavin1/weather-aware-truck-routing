#!/usr/bin/env bash
# Build the image locally for the server's CPU, ship it over SSH and restart.
# Usage: deploy/oci/deploy.sh [ssh-host] [domain]
#   defaults: OCI_AMD_1, truck.cruciblebench.xyz
# The domain's DNS A record must point at the server, with ports 80/443 open.
set -euo pipefail
HOST="${1:-OCI_AMD_1}"
DOMAIN="${2:-truck.cruciblebench.xyz}"
REMOTE_DIR="spotter-takehome"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ARCH="$(ssh "$HOST" uname -m)"
case "$ARCH" in x86_64) PLATFORM=linux/amd64 ;; aarch64) PLATFORM=linux/arm64 ;; *) echo "unknown arch $ARCH"; exit 1 ;; esac

echo "==> Building image for $PLATFORM"
docker buildx build --platform "$PLATFORM" -t weather-aware-truck-routing:latest --load "$ROOT"

echo "==> Shipping image to $HOST"
docker save weather-aware-truck-routing:latest | gzip | ssh "$HOST" "docker load"

echo "==> Syncing compose file and Caddyfile"
ssh "$HOST" "mkdir -p ~/$REMOTE_DIR"
scp "$ROOT/deploy/oci/compose.yaml" "$ROOT/deploy/oci/Caddyfile" "$HOST:$REMOTE_DIR/"
ssh "$HOST" "cd ~/$REMOTE_DIR && test -f .env || { echo 'DJANGO_SECRET_KEY='\$(head -c 32 /dev/urandom | base64 | tr -d '/+=') > .env; chmod 600 .env; }; sed -i '/^SITE_DOMAIN=/d' .env; echo SITE_DOMAIN=$DOMAIN >> .env"

echo "==> Starting"
ssh "$HOST" "cd ~/$REMOTE_DIR && docker compose up -d --remove-orphans && docker image prune -f >/dev/null"
sleep 8
ssh "$HOST" "cd ~/$REMOTE_DIR && docker compose ps"
echo "==> https://$DOMAIN"
