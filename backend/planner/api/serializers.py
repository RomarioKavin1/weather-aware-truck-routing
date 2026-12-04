from rest_framework import serializers

from ..domain.geo import haversine_mi
from ..domain.sampling import ALLOWED_INTERVALS_MI
from ..services.plan import departure_now, validate_departure

MIN_WEIGHT_LB = 1_000
MAX_WEIGHT_LB = 120_000


class PlaceSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)
    label = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class PlanRequestSerializer(serializers.Serializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    departure_local = serializers.DateTimeField(
        help_text="Wall-clock time at the origin, without offset, e.g. 2026-12-05T08:00",
        default_timezone=None,
        required=False,
        allow_null=True,
    )
    weight_lb = serializers.FloatField(min_value=MIN_WEIGHT_LB, max_value=MAX_WEIGHT_LB)
    interval_mi = serializers.ChoiceField(choices=ALLOWED_INTERVALS_MI, default=25)
    hos = serializers.BooleanField(default=False)

    def validate_departure_local(self, value):
        # Ignore any offset the client sent: departure is the origin's local wall clock.
        return None if value is None else value.replace(tzinfo=None, second=0, microsecond=0)

    def validate(self, attrs):
        o, d = attrs["origin"], attrs["destination"]
        if haversine_mi((o["lat"], o["lon"]), (d["lat"], d["lon"])) < 5:
            raise serializers.ValidationError({"destination": "Origin and destination must be at least 5 miles apart."})
        if attrs.get("departure_local") is None:
            attrs["departure_local"] = departure_now((o["lat"], o["lon"]))
        problem = validate_departure(attrs["departure_local"], (o["lat"], o["lon"]))
        if problem:
            raise serializers.ValidationError({"departure_local": problem})
        return attrs


class GeocodeQuerySerializer(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=120)
