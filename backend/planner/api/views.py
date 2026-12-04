import hashlib
import json
import logging

from django.conf import settings
from django.core.cache import cache
from django.http import FileResponse, Http404
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from ..services import geocode
from ..services.http import UpstreamError
from ..services.plan import PlanRequest, build_plan
from .serializers import GeocodeQuerySerializer, PlanRequestSerializer

log = logging.getLogger(__name__)
PLAN_CACHE_TTL_S = 10 * 60


class PlanThrottle(AnonRateThrottle):
    scope = "plan"


class PlanView(APIView):
    throttle_classes = [PlanThrottle]

    def post(self, request):
        ser = PlanRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data

        key = "plan:" + hashlib.sha1(json.dumps(v, sort_keys=True, default=str).encode()).hexdigest()
        cached = cache.get(key)
        if cached is not None:
            return Response({**cached, "meta": {**cached["meta"], "cached": True}})

        req = PlanRequest(
            origin=(v["origin"]["lat"], v["origin"]["lon"]),
            origin_label=v["origin"]["label"],
            destination=(v["destination"]["lat"], v["destination"]["lon"]),
            destination_label=v["destination"]["label"],
            departure_local=v["departure_local"],
            weight_lb=v["weight_lb"],
            interval_mi=int(v["interval_mi"]),
            hos=v["hos"],
        )
        try:
            plan = build_plan(req)
        except UpstreamError as exc:
            return Response({"detail": exc.message}, status=exc.status)
        plan["meta"]["cached"] = False
        cache.set(key, plan, PLAN_CACHE_TTL_S)
        return Response(plan)


class GeocodeView(APIView):
    def get(self, request):
        ser = GeocodeQuerySerializer(data=request.query_params)
        ser.is_valid(raise_exception=True)
        try:
            return Response(geocode.search(ser.validated_data["q"]))
        except UpstreamError as exc:
            return Response({"detail": exc.message}, status=exc.status)


class HealthView(APIView):
    def get(self, request):
        return Response({"status": "ok"})


def spa_index(request, *args, **kwargs):
    """Serve the React app for any non-API path (client-side routing)."""
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        raise Http404("Frontend not built. Run `npm run build` in frontend/.")
    return FileResponse(open(index, "rb"), content_type="text/html")
