
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.leadership_models import LeadershipAppointment

from .leadership_permissions import CanManageLeadership
from .leadership_serializers import LeadershipAppointmentSerializer


class LeadershipAppointmentListCreateView(generics.ListCreateAPIView):
    serializer_class = LeadershipAppointmentSerializer
    permission_classes = [CanManageLeadership]

    def get_queryset(self):
        return (
            LeadershipAppointment.objects
            .select_related("user", "appointed_by", "campus")
            .order_by("-starts_on", "role")
        )


class LeadershipAppointmentDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = LeadershipAppointmentSerializer
    permission_classes = [CanManageLeadership]
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        return LeadershipAppointment.objects.select_related(
            "user",
            "appointed_by",
            "campus",
        )


class EndLeadershipAppointmentView(APIView):
    permission_classes = [CanManageLeadership]

    def post(self, request, appointment_id):
        appointment = get_object_or_404(
            LeadershipAppointment.objects.select_for_update(),
            pk=appointment_id,
        )

        if not appointment.is_active:
            return Response(
                {"detail": "This appointment has already ended."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        today = timezone.localdate()

        appointment.is_active = False
        appointment.ends_on = today

        appointment.full_clean()
        appointment.save(
            update_fields=[
                "is_active",
                "ends_on",
                "updated_at",
            ]
        )

        return Response(
            {
                "detail": "Leadership appointment ended successfully.",
                "appointment": LeadershipAppointmentSerializer(
                    appointment
                ).data,
            },
            status=status.HTTP_200_OK,
        )
