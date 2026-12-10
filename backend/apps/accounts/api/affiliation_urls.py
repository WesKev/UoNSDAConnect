
from django.urls import path

from apps.accounts.api.affiliation_views import (
    MyAffiliationsView,
    MyYearGroupHistoryView,
)


urlpatterns = [
    path(
        "membership/affiliations/",
        MyAffiliationsView.as_view(),
        name="my-affiliations",
    ),
    path(
        "membership/year-group-history/",
        MyYearGroupHistoryView.as_view(),
        name="my-year-group-history",
    ),
]
