from django.db.models import Q
from django.utils import timezone
from rest_framework.permissions import BasePermission

from apps.accounts.api.leadership_permissions import CanManageLeadership
from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.models import YearGroupManagementGrant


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

        today = timezone.localdate()

        is_overall_head_elder = LeadershipAppointment.objects.filter(
            user=user,
            role=LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
            scope=LeadershipAppointment.Scope.OVERALL,
            campus__isnull=True,
            is_active=True,
            starts_on__lte=today,
        ).filter(
            Q(ends_on__isnull=True) | Q(ends_on__gte=today)
        ).exists()

        if is_overall_head_elder:
            return True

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
    message = (
        "Only an authorised Overall Head Elder or administrator "
        "can manage departments and their leadership appointments."
    )