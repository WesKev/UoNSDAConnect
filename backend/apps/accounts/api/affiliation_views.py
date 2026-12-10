
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from apps.accounts.models import Affiliation, YearGroupAssignment
from apps.accounts.api.affiliation_serializers import (
    AffiliationSerializer,
    YearGroupAssignmentSerializer,
)


class MyAffiliationsView(generics.ListAPIView):
    serializer_class = AffiliationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            Affiliation.objects
            .filter(profile__user=self.request.user)
            .select_related("campus")
            .order_by("-is_active", "-start_date")
        )


class MyYearGroupHistoryView(generics.ListAPIView):
    serializer_class = YearGroupAssignmentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            YearGroupAssignment.objects
            .filter(profile__user=self.request.user)
            .select_related("year_group", "assigned_by")
            .order_by("-effective_from", "-assigned_at")
        )
