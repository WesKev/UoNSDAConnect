from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.church.models import DepartmentLeadershipAppointment
from apps.church.department_audit_models import DepartmentLeadershipAuditEvent
from apps.church.department_audit_services import (
    department_appointment_snapshot,
    record_department_appointment_event,
)
from .permissions import CanManageDepartmentAppointments


class DepartmentAppointmentActionView(APIView):
    permission_classes = [
        IsAuthenticated,
        CanManageDepartmentAppointments,
    ]

    action = None

    def post(self, request, appointment_id):
        reason = request.data.get("reason", "")

        if not isinstance(reason, str) or not reason.strip():
            return Response(
                {"reason": "A reason is mandatory for this action."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            appointment = get_object_or_404(
                DepartmentLeadershipAppointment.objects
                .select_for_update()
                .select_related(
                    "user",
                    "department_unit",
                    "department_unit__department",
                    "department_unit__campus",
                ),
                pk=appointment_id,
            )

            self.check_object_permissions(request, appointment)

            before_state = department_appointment_snapshot(appointment)

            if self.action == "REVERSED":
                if not appointment.is_active:
                    return Response(
                        {
                            "detail": (
                                "This appointment is already inactive. "
                                "It cannot be reversed again."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                appointment.is_active = False

            elif self.action == "REINSTATED":
                if appointment.is_active:
                    return Response(
                        {
                            "detail": (
                                "This appointment is already active."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                appointment.is_active = True

            else:
                return Response(
                    {"detail": "Unsupported appointment action."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            try:
                appointment.full_clean()
                appointment.save(
                    update_fields=["is_active", "updated_at"]
                )
            except DjangoValidationError as exc:
                return Response(
                    {"detail": exc.message_dict if hasattr(
                        exc, "message_dict"
                    ) else exc.messages},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            except IntegrityError:
                return Response(
                    {
                        "detail": (
                            "This appointment conflicts with another "
                            "active appointment. Resolve the conflict "
                            "before proceeding."
                        )
                    },
                    status=status.HTTP_409_CONFLICT,
                )

            after_state = department_appointment_snapshot(appointment)

            record_department_appointment_event(
                appointment=appointment,
                actor=request.user,
                action=self.action,
                reason=reason,
                before_state=before_state,
                after_state=after_state,
            )

        return Response(
            {
                "detail": (
                    "Appointment reversed successfully."
                    if self.action == "REVERSED"
                    else "Appointment reinstated successfully."
                ),
                "appointment_id": appointment.pk,
                "is_active": appointment.is_active,
                "audit_action": self.action,
            },
            status=status.HTTP_200_OK,
        )


class ReverseDepartmentAppointmentView(DepartmentAppointmentActionView):
    action = DepartmentLeadershipAuditEvent.Action.REVERSED


class ReinstateDepartmentAppointmentView(DepartmentAppointmentActionView):
    action = DepartmentLeadershipAuditEvent.Action.REINSTATED