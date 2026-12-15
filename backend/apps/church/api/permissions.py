from django.db.models import Q
from django.utils import timezone

from rest_framework.permissions import BasePermission

from apps.accounts.api.leadership_permissions import CanManageLeadership
from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.models import YearGroupManagementGrant


def active_church_leadership(user):
    today = timezone.localdate()

    return LeadershipAppointment.objects.filter(
        user=user,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    )


def is_overall_head_elder(user):
    return active_church_leadership(user).filter(
        role=LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
        scope=LeadershipAppointment.Scope.OVERALL,
        campus__isnull=True,
    ).exists()


def is_overall_church_clerk(user):
    return active_church_leadership(user).filter(
        role=LeadershipAppointment.Role.OVERALL_CHURCH_CLERK,
        scope=LeadershipAppointment.Scope.OVERALL,
        campus__isnull=True,
    ).exists()


def is_campus_church_clerk(user):
    return active_church_leadership(user).filter(
        role=LeadershipAppointment.Role.CAMPUS_CLERK,
        scope=LeadershipAppointment.Scope.CAMPUS,
        campus__isnull=False,
    ).exists()


class CanManageYearGroups(BasePermission):
    message = (
        "You must be an Overall Head Elder, administrator, "
        "or an authorised Year Group manager."
    )

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if user.is_staff or user.is_superuser:
            return True

        if is_overall_head_elder(user):
            return True

        today = timezone.localdate()

        return YearGroupManagementGrant.objects.filter(
            user=user,
            is_active=True,
            starts_on__lte=today,
        ).filter(
            Q(ends_on__isnull=True) | Q(ends_on__gte=today)
        ).exists()


class CanManageYearGroupGrants(CanManageLeadership):
    message = (
        "Only an Overall Head Elder or administrator "
        "can delegate Year Group management authority."
    )


class CanManageDepartments(CanManageLeadership):
    """
    Department structure management.

    Creating, editing, and redefining departments and units
    remains restricted to authorised overall leadership
    and technical administrators.
    """

    message = (
        "Only an authorised Overall Head Elder or administrator "
        "can manage department structures."
    )


class CanManageDepartmentAppointments(BasePermission):
    """
    Department leadership appointment management.

    Overall Head Elders:
        Organisation-wide appointment authority.

    Overall Church Clerks:
        Organisation-wide appointment recording authority.

    Campus Church Clerks:
        Appointment recording authority within their own campus.

    Technical administrators:
        Organisation-wide authority.
    """

    message = (
        "You are not authorised to manage department leadership "
        "appointments within this organisational scope."
    )

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if user.is_staff or user.is_superuser:
            return True

        return (
            is_overall_head_elder(user)
            or is_overall_church_clerk(user)
            or is_campus_church_clerk(user)
        )

    def has_object_permission(self, request, view, obj):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if user.is_staff or user.is_superuser:
            return True

        if (
            is_overall_head_elder(user)
            or is_overall_church_clerk(user)
        ):
            return True

        campus_id = None
        scope = None

        # Department appointment
        if isinstance(obj, type(None)):
            return False

        if hasattr(obj, "department_unit"):
            unit = obj.department_unit
            campus_id = unit.campus_id
            scope = unit.scope

        # Department unit
        elif hasattr(obj, "department") and hasattr(obj, "campus_id"):
            campus_id = obj.campus_id
            scope = obj.scope

        if not campus_id or scope != "CAMPUS":
            return False

        return active_church_leadership(user).filter(
            role=LeadershipAppointment.Role.CAMPUS_CLERK,
            scope=LeadershipAppointment.Scope.CAMPUS,
            campus_id=campus_id,
        ).exists()