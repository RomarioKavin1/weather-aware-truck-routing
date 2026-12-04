"""Shared HTTP session for outbound API calls."""

import requests
from django.conf import settings

session = requests.Session()
session.headers["User-Agent"] = settings.OUTBOUND_USER_AGENT


class UpstreamError(Exception):
    """An external service failed. `message` is safe to show to the user."""

    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.message = message
        self.status = status
