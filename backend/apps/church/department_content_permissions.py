from django.db.models import Q
from django.utils import timezone

from apps.accounts.leadership_models import LeadershipAppointment

from .models import DepartmentLeadershipAppointment


CONTENT_MANAGEMENT_ROLES = [
    DepartmentLeadershipAppointment.Role.HEAD,
    DepartmentLeadershipAppointment.Role.ASSISTANT,
]

OVERALL_CHAT_CAMPUS_ROLES = [
    DepartmentLeadershipAppointment.Role.HEAD,
    DepartmentLeadershipAppointment.Role.ASSISTANT,
]


def is_staff_user(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser)
    )


def is_overall_head_elder(user):
    if not user or not user.is_authenticated:
        return False

    today = timezone.localdate()

    return LeadershipAppointment.objects.filter(
        user=user,
        role=LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
        scope=LeadershipAppointment.Scope.OVERALL,
        campus__isnull=True,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    ).exists()


def can_oversee_departments(user):
    """
    OHE Main and technical administrators have organisational oversight.
    """
    return (
        is_staff_user(user)
        or is_overall_head_elder(user)
    )


def current_appointments(user, department_unit=None, department=None):
    """
    Return only currently valid department leadership appointments.
    """
    if not user or not user.is_authenticated:
        return DepartmentLeadershipAppointment.objects.none()

    today = timezone.localdate()

    queryset = DepartmentLeadershipAppointment.objects.filter(
        user=user,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    )

    if department_unit is not None:
        queryset = queryset.filter(
            department_unit=department_unit
        )

    if department is not None:
        queryset = queryset.filter(
            department_unit__department=department
        )

    return queryset


def can_manage_department_unit(user, department_unit):
    """
    Management authority belongs to:
    - OHE Main and technical administrators.
    - Heads and Assistants appointed to that exact unit.

    Elders in Charge are members, not automatic content managers.
    """
    if can_oversee_departments(user):
        return True

    return current_appointments(
        user,
        department_unit=department_unit,
    ).filter(
        role__in=CONTENT_MANAGEMENT_ROLES
    ).exists()


def can_access_department_chat(user, department_unit):
    """
    Chat access follows department membership.

    Campus unit:
        Campus Head, Assistant and Elder in Charge.

    Overall unit:
        Overall Head, Assistant and Elder in Charge,
        plus campus Heads and Assistants of that department.

    Campus Elders do not automatically join the overall chat.
    """
    if can_oversee_departments(user):
        return True

    appointments = current_appointments(
        user,
        department=department_unit.department,
    )

    if department_unit.scope == "OVERALL":
        return appointments.filter(
            Q(department_unit=department_unit)
            | Q(
                department_unit__scope="CAMPUS",
                role__in=OVERALL_CHAT_CAMPUS_ROLES,
            )
        ).exists()

    return appointments.filter(
        department_unit=department_unit
    ).exists()


def can_respond_to_department_suggestions(user, department):
    """
    Department-wide suggestions can be handled by:
    - OHE Main and technical administrators.
    - Overall Department Heads and Assistants.

    Campus leadership does not automatically grant this authority.
    """
    if can_oversee_departments(user):
        return True

    return current_appointments(
        user,
        department=department,
    ).filter(
        department_unit__scope="OVERALL",
        role__in=CONTENT_MANAGEMENT_ROLES,
    ).exists()