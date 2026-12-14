from django.db.models import Q
from django.utils import timezone

from .models import DepartmentLeadershipAppointment


CONTENT_MANAGEMENT_ROLES = [
    DepartmentLeadershipAppointment.Role.HEAD,
    DepartmentLeadershipAppointment.Role.ASSISTANT,
]


def is_staff_user(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser)
    )


def current_appointments(user, department_unit=None, department=None):
    today = timezone.localdate()

    queryset = DepartmentLeadershipAppointment.objects.filter(
        user=user,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    )

    if department_unit is not None:
        queryset = queryset.filter(department_unit=department_unit)

    if department is not None:
        queryset = queryset.filter(
            department_unit__department=department
        )

    return queryset


def can_manage_department_unit(user, department_unit):
    if is_staff_user(user):
        return True

    return current_appointments(
        user,
        department_unit=department_unit,
    ).filter(role__in=CONTENT_MANAGEMENT_ROLES).exists()


def can_access_department_chat(user, department_unit):
    if is_staff_user(user):
        return True

    return current_appointments(
        user,
        department_unit=department_unit,
    ).exists()


def can_respond_to_department_suggestions(user, department):
    if is_staff_user(user):
        return True

    return current_appointments(
        user,
        department=department,
    ).exists()