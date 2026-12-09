
from django.utils import timezone
from rest_framework.permissions import BasePermission

from apps.accounts.leadership_models import LeadershipAppointment


class CanManageLeadership(BasePermission):
    message = (
        "You must be an authorised Overall Head Elder or administrator "
        "to manage leadership appointments."
    )

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if user.is_staff or user.is_superuser:
            return True

        today = timezone.localdate()

        return LeadershipAppointment.objects.filter(
            user=user,
            role=LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
            scope=LeadershipAppointment.Scope.OVERALL,
            campus__isnull=True,
            is_active=True,
            starts_on__lte=today,
        ).filter(
            models_end_date_filter(today)
        ).exists()


def models_end_date_filter(today):
    from django.db.models import Q

    return Q(ends_on__isnull=True) | Q(ends_on__gte=today)
