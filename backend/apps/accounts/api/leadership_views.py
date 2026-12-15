from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import ValidationError

from apps.accounts.leadership_models import LeadershipAppointment
from apps.accounts.audit_models import LeadershipAppointmentAuditEvent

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

    @transaction.atomic
    def post(self, request, appointment_id):
        reason = str(request.data.get("reason", "")).strip()

        if not reason:
            raise ValidationError({
                "reason": "A reason is required to end an appointment."
            })

        appointment = get_object_or_404(
            LeadershipAppointment.objects.select_for_update().select_related(
                "user",
                "campus",
            ),
            pk=appointment_id,
        )

        if not appointment.is_active:
            return Response(
                {"detail": "This appointment has already ended."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        before_state = {
            "user_id": appointment.user_id,
            "user_name": appointment.user.get_full_name(),
            "role": appointment.role,
            "scope": appointment.scope,
            "campus_id": appointment.campus_id,
            "campus_name": (
                appointment.campus.name
                if appointment.campus_id else None
            ),
            "starts_on": appointment.starts_on.isoformat(),
            "ends_on": (
                appointment.ends_on.isoformat()
                if appointment.ends_on else None
            ),
            "is_active": appointment.is_active,
            "notes": appointment.notes,
        }

        appointment.is_active = False
        appointment.ends_on = timezone.localdate()

        appointment.full_clean()
        appointment.save(
            update_fields=[
                "is_active",
                "ends_on",
                "updated_at",
            ]
        )

        after_state = {
            **before_state,
            "ends_on": appointment.ends_on.isoformat(),
            "is_active": False,
        }

        LeadershipAppointmentAuditEvent.objects.create(
            appointment=appointment,
            actor=request.user,
            action=LeadershipAppointmentAuditEvent.Action.ENDED,
            reason=reason,
            before_state=before_state,
            after_state=after_state,
        )

        return Response(
            {
                "detail": "Leadership appointment ended successfully.",
                "appointment": LeadershipAppointmentSerializer(
                    appointment,
                    context={"request": request},
                ).data,
            },
            status=status.HTTP_200_OK,
        )