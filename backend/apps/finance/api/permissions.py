from django.utils import timezone
from rest_framework.permissions import BasePermission

from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.models import DepartmentLeadershipAppointment


OVERALL_FINANCE_ROLES = {
    LeadershipAppointment.Role.OVERALL_TREASURER,
    LeadershipAppointment.Role.OVERALL_ASSISTANT_TREASURER,
    LeadershipAppointment.Role.OVERALL_FINANCE_ELDER,
    LeadershipAppointment.Role.OVERALL_FINANCE_VIEWER,
    LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
    LeadershipAppointment.Role.OVERALL_HEAD_ELDER_LIAISON,
    LeadershipAppointment.Role.OVERALL_HEAD_ELDER_ADMINISTRATION,
}

OVERALL_LEDGER_ROLES = OVERALL_FINANCE_ROLES

CAMPUS_BALANCE_ROLES = {
    LeadershipAppointment.Role.CAMPUS_TREASURER,
    LeadershipAppointment.Role.CAMPUS_ASSISTANT_TREASURER,
    LeadershipAppointment.Role.CAMPUS_FINANCE_ELDER,
    LeadershipAppointment.Role.CAMPUS_HEAD_ELDER,
    LeadershipAppointment.Role.CAMPUS_HEAD_ELDER_ASSISTANT,
}

CAMPUS_LEDGER_ROLES = {
    LeadershipAppointment.Role.CAMPUS_TREASURER,
    LeadershipAppointment.Role.CAMPUS_ASSISTANT_TREASURER,
}


def active_leadership_appointments(user):
    if not user or not user.is_authenticated:
        return LeadershipAppointment.objects.none()

    today = timezone.localdate()

    return LeadershipAppointment.objects.filter(
        user=user,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        __import__("django.db.models", fromlist=["Q"]).Q(ends_on__isnull=True)
        | __import__("django.db.models", fromlist=["Q"]).Q(ends_on__gte=today)
    )


def has_overall_role(user, roles):
    return active_leadership_appointments(user).filter(
        scope=LeadershipAppointment.Scope.OVERALL,
        campus__isnull=True,
        role__in=roles,
    ).exists()


def has_campus_role(user, campus_id, roles):
    if not campus_id:
        return False

    return active_leadership_appointments(user).filter(
        scope=LeadershipAppointment.Scope.CAMPUS,
        campus_id=campus_id,
        role__in=roles,
    ).exists()


def has_department_role(user, department_unit_id):
    if not user or not user.is_authenticated or not department_unit_id:
        return False

    today = timezone.localdate()

    return DepartmentLeadershipAppointment.objects.filter(
        user=user,
        department_unit_id=department_unit_id,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        __import__("django.db.models", fromlist=["Q"]).Q(ends_on__isnull=True)
        | __import__("django.db.models", fromlist=["Q"]).Q(ends_on__gte=today)
    ).exists()


def account_campus_id(account):
    if account.campus_id:
        return account.campus_id

    if account.department_unit_id:
        return account.department_unit.campus_id

    return None


def can_view_account_balance(user, account):
    if not user or not user.is_authenticated:
        return False

    if user.is_staff or user.is_superuser:
        return True

    if account.scope == "OVERALL":
        return has_overall_role(user, OVERALL_FINANCE_ROLES)

    if account.scope == "CAMPUS":
        return has_campus_role(
            user,
            account.campus_id,
            CAMPUS_BALANCE_ROLES,
        )

    if account.scope == "DEPARTMENT":
        if has_department_role(user, account.department_unit_id):
            return True

        if account_campus_id(account):
            return has_campus_role(
                user,
                account_campus_id(account),
                CAMPUS_BALANCE_ROLES,
            )

        return has_overall_role(user, OVERALL_FINANCE_ROLES)

    return False


def can_view_ledger_entry(user, entry):
    if not user or not user.is_authenticated:
        return False

    if user.is_staff or user.is_superuser:
        return True

    account = entry.account

    if account.scope == "OVERALL":
        return has_overall_role(user, OVERALL_LEDGER_ROLES)

    campus_id = account_campus_id(account)

    if campus_id:
        return has_campus_role(
            user,
            campus_id,
            CAMPUS_LEDGER_ROLES,
        )

    return has_overall_role(user, OVERALL_LEDGER_ROLES)


def can_view_contributor_identity(user, entry):
    if not user or not user.is_authenticated:
        return False

    if user.is_staff or user.is_superuser:
        return True

    return has_overall_role(
        user,
        {LeadershipAppointment.Role.OVERALL_TREASURER},
    )


def can_refresh_account_balance(user, account):
    if not user or not user.is_authenticated:
        return False

    if user.is_staff or user.is_superuser:
        return True

    if account.scope == "OVERALL":
        return has_overall_role(
            user,
            {
                LeadershipAppointment.Role.OVERALL_TREASURER,
                LeadershipAppointment.Role.OVERALL_ASSISTANT_TREASURER,
            },
        )

    campus_id = account_campus_id(account)

    return has_campus_role(
        user,
        campus_id,
        {
            LeadershipAppointment.Role.CAMPUS_TREASURER,
            LeadershipAppointment.Role.CAMPUS_ASSISTANT_TREASURER,
        },
    )


class CanViewFinance(BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
        )


class CanManageFinance(BasePermission):
    def has_permission(self, request, view):
        user = request.user

        return bool(
            user
            and user.is_authenticated
            and (
                user.is_staff
                or user.is_superuser
                or has_overall_role(
                    user,
                    {LeadershipAppointment.Role.OVERALL_TREASURER},
                )
            )
        )