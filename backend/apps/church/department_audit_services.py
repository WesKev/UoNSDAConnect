from django.db import transaction
from django.utils import timezone

from .department_audit_models import DepartmentLeadershipAuditEvent


def department_appointment_snapshot(appointment):
    """Capture the complete relevant state of an appointment."""

    unit = appointment.department_unit
    department = unit.department
    campus = unit.campus
    user = appointment.user

    return {
        "appointment_id": appointment.pk,
        "department_unit_id": unit.pk,
        "department_id": department.pk,
        "department_name": department.name,
        "scope": unit.scope,
        "campus_id": campus.pk if campus else None,
        "campus_name": campus.name if campus else None,
        "user_id": user.pk,
        "user_name": user.get_full_name(),
        "user_email": user.email,
        "role": appointment.role,
        "spiritual_year": appointment.spiritual_year,
        "starts_on": (
            appointment.starts_on.isoformat()
            if appointment.starts_on else None
        ),
        "ends_on": (
            appointment.ends_on.isoformat()
            if appointment.ends_on else None
        ),
        "is_active": appointment.is_active,
        "notes": appointment.notes,
    }


@transaction.atomic
def record_department_appointment_event(
    *,
    appointment,
    actor,
    action,
    reason,
    before_state=None,
    after_state=None,
):
    """
    Record an immutable department leadership audit event.

    Call this inside the same transaction as the appointment operation.
    """

    if not reason or not reason.strip():
        raise ValueError("An audit reason is required.")

    return DepartmentLeadershipAuditEvent.objects.create(
        appointment=appointment,
        actor=actor,
        action=action,
        reason=reason.strip(),
        before_state=before_state or {},
        after_state=after_state or {},
    )