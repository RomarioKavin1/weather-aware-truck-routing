from django.urls import include, path, re_path

from planner.api.views import spa_index

urlpatterns = [
    path("api/", include("planner.api.urls")),
    re_path(r"^(?!api/).*$", spa_index),
]
