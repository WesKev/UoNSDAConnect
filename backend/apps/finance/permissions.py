from django.db.models import Q
from django.utils import timezone

from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.models import DepartmentLeadershipAppointment

from .models import FinancialAccount


def active_leadership(user, roles, scope=None, campus_id=None):
    """
    Return the user's current leadership appointments.

    An appointment is current when:
    - It is active.
    - Its start date has arrived.
    - Its end date has not passed.
    """
    if not user or not user.is_authenticated:
        return LeadershipAppointment.objects.none()

    today = timezone.localdate()

    queryset = LeadershipAppointment.objects.filter(
        user=user,
        role__in=roles,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    )

    if scope:
        queryset = queryset.filter(scope=scope)

    if campus_id is not None:
        queryset = queryset.filter(campus_id=campus_id)

    return queryset


def has_leadership_role(
    user,
    role,
    scope=None,
    campus_id=None,
):
    return active_leadership(
        user=user,
        roles=[role],
        scope=scope,
        campus_id=campus_id,
    ).exists()


def has_any_leadership_role(
    user,
    roles,
    scope=None,
    campus_id=None,
):
    return active_leadership(
        user=user,
        roles=roles,
        scope=scope,
        campus_id=campus_id,
    ).exists()


def is_finance_staff(user):
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser)
    )


OVERALL_FINANCE_ROLES = [
    LeadershipAppointment.Role.OVERALL_TREASURER,
    LeadershipAppointment.Role.OVERALL_ASSISTANT_TREASURER,
    LeadershipAppointment.Role.OVERALL_FINANCE_ELDER,
    LeadershipAppointment.Role.OVERALL_FINANCE_VIEWER,
    LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
    LeadershipAppointment.Role.OVERALL_HEAD_ELDER_LIAISON,
    LeadershipAppointment.Role.OVERALL_HEAD_ELDER_ADMINISTRATION,
]

OVERALL_LEDGER_VIEW_ROLES = OVERALL_FINANCE_ROLES

CAMPUS_BALANCE_VIEW_ROLES = [
    LeadershipAppointment.Role.CAMPUS_TREASURER,
    LeadershipAppointment.Role.CAMPUS_ASSISTANT_TREASURER,
    LeadershipAppointment.Role.CAMPUS_FINANCE_ELDER,
    LeadershipAppointment.Role.CAMPUS_HEAD_ELDER,
    LeadershipAppointment.Role.CAMPUS_HEAD_ELDER_ASSISTANT,
]

CAMPUS_LEDGER_VIEW_ROLES = [
    LeadershipAppointment.Role.CAMPUS_TREASURER,
    LeadershipAppointment.Role.CAMPUS_ASSISTANT_TREASURER,
]

CAMPUS_REFRESH_ROLES = [
    LeadershipAppointment.Role.CAMPUS_TREASURER,
    LeadershipAppointment.Role.CAMPUS_ASSISTANT_TREASURER,
]

OVERALL_REFRESH_ROLES = [
    LeadershipAppointment.Role.OVERALL_TREASURER,
    LeadershipAppointment.Role.OVERALL_ASSISTANT_TREASURER,
]


def can_view_department_balance(user, department_unit):
    """
    Department Heads, Assistant Heads and Elders in Charge
    can view their own department's balance.
    """
    if is_finance_staff(user):
        return True

    today = timezone.localdate()

    return DepartmentLeadershipAppointment.objects.filter(
        user=user,
        department_unit=department_unit,
        role__in=[
            DepartmentLeadershipAppointment.Role.HEAD,
            DepartmentLeadershipAppointment.Role.ASSISTANT,
            DepartmentLeadershipAppointment.Role.ELDER_IN_CHARGE,
        ],
        is_active=True,
        starts_on__lte=today,
    ).filter(
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    ).exists()


def can_view_account_balance(user, account):
    """
    Determines whether a user can see an account's balance.

    Department leaders see only their own department account.
    Campus and Overall finance leadership see accounts within
    their authorised scope.
    """
    if is_finance_staff(user):
        return True

    if account.scope == FinancialAccount.Scope.OVERALL:
        return has_any_leadership_role(
            user,
            OVERALL_FINANCE_ROLES,
            scope=LeadershipAppointment.Scope.OVERALL,
        )

    if account.scope == FinancialAccount.Scope.CAMPUS:
        return has_any_leadership_role(
            user,
            CAMPUS_BALANCE_VIEW_ROLES,
            scope=LeadershipAppointment.Scope.CAMPUS,
            campus_id=account.campus_id,
        )

    if account.scope == FinancialAccount.Scope.DEPARTMENT:
        if can_view_department_balance(user, account.department_unit):
            return True

        unit = account.department_unit

        if unit.scope == "OVERALL":
            return has_any_leadership_role(
                user,
                OVERALL_FINANCE_ROLES,
                scope=LeadershipAppointment.Scope.OVERALL,
            )

        if unit.scope == "CAMPUS":
            return has_any_leadership_role(
                user,
                CAMPUS_BALANCE_VIEW_ROLES,
                scope=LeadershipAppointment.Scope.CAMPUS,
                campus_id=unit.campus_id,
            )

    return False


def can_view_ledger(user, account):
    """
    Transaction details are more restricted than account balances.

    Campus Head Elders and Finance Elders can see balances,
    but do not automatically receive transaction-level access.
    """
    if is_finance_staff(user):
        return True

    if account.scope == FinancialAccount.Scope.OVERALL:
        return has_any_leadership_role(
            user,
            OVERALL_LEDGER_VIEW_ROLES,
            scope=LeadershipAppointment.Scope.OVERALL,
        )

    if account.scope == FinancialAccount.Scope.CAMPUS:
        return has_any_leadership_role(
            user,
            CAMPUS_LEDGER_VIEW_ROLES,
            scope=LeadershipAppointment.Scope.CAMPUS,
            campus_id=account.campus_id,
        )

    if account.scope == FinancialAccount.Scope.DEPARTMENT:
        unit = account.department_unit

        if unit.scope == "OVERALL":
            return has_any_leadership_role(
                user,
                OVERALL_LEDGER_VIEW_ROLES,
                scope=LeadershipAppointment.Scope.OVERALL,
            )

        if unit.scope == "CAMPUS":
            return has_any_leadership_role(
                user,
                CAMPUS_LEDGER_VIEW_ROLES,
                scope=LeadershipAppointment.Scope.CAMPUS,
                campus_id=unit.campus_id,
            )

    return False


def can_view_contributor_identity(user, ledger_entry):
    """
    Only the Overall Treasurer receives unrestricted contributor
    identity access. A contributor may see their own contribution.
    """
    if is_finance_staff(user):
        return True

    if (
        ledger_entry.contributor_id
        and ledger_entry.contributor_id == user.id
    ):
        return True

    return has_leadership_role(
        user,
        LeadershipAppointment.Role.OVERALL_TREASURER,
        scope=LeadershipAppointment.Scope.OVERALL,
    )


def can_refresh_account_balance(user, account):
    """
    Overall Treasurer and Assistant Overall Treasurer:
    can refresh balances across the church.

    Campus Treasurer and Assistant Campus Treasurer:
    can refresh accounts within their own campus.
    """
    if is_finance_staff(user):
        return True

    if has_any_leadership_role(
        user,
        OVERALL_REFRESH_ROLES,
        scope=LeadershipAppointment.Scope.OVERALL,
    ):
        return True

    campus_id = None

    if account.scope == FinancialAccount.Scope.CAMPUS:
        campus_id = account.campus_id

    elif account.scope == FinancialAccount.Scope.DEPARTMENT:
        campus_id = account.department_unit.campus_id

    if campus_id is None:
        return False

    return has_any_leadership_role(
        user,
        CAMPUS_REFRESH_ROLES,
        scope=LeadershipAppointment.Scope.CAMPUS,
        campus_id=campus_id,
    )


def can_confirm_campus_requisition(user, requisition, confirmation_type):
    """
    Campus-level requisitions require confirmation by:
    - The Campus Treasurer.
    - The Campus Head Elder.

    Assistants do not inherit these approval powers.
    """
    if not requisition.is_campus_requisition:
        return False

    campus_id = requisition.department_unit.campus_id

    if confirmation_type == "TREASURER":
        role = LeadershipAppointment.Role.CAMPUS_TREASURER

    elif confirmation_type == "HEAD_ELDER":
        role = LeadershipAppointment.Role.CAMPUS_HEAD_ELDER

    else:
        return False

    return has_leadership_role(
        user,
        role,
        scope=LeadershipAppointment.Scope.CAMPUS,
        campus_id=campus_id,
    )


def can_give_final_approval(user, requisition, approval_type):
    """
    Exactly two final approval roles exist:
    Overall Treasurer and main Overall Head Elder.

    The service layer must additionally ensure that the two
    approvals come from different people.
    """
    if approval_type == "TREASURER":
        role = LeadershipAppointment.Role.OVERALL_TREASURER

    elif approval_type == "HEAD_ELDER":
        role = LeadershipAppointment.Role.OVERALL_HEAD_ELDER

    else:
        return False

    return has_leadership_role(
        user,
        role,
        scope=LeadershipAppointment.Scope.OVERALL,
    )


def can_execute_disbursement(user):
    """
    Only the Overall Treasurer can execute an approved payment.
    """
    return has_leadership_role(
        user,
        LeadershipAppointment.Role.OVERALL_TREASURER,
        scope=LeadershipAppointment.Scope.OVERALL,
    )


def can_review_identity_disclosure(user):
    """
    Only the Overall Treasurer can approve or decline requests
    to reveal contributor identities.
    """
    return has_leadership_role(
        user,
        LeadershipAppointment.Role.OVERALL_TREASURER,
        scope=LeadershipAppointment.Scope.OVERALL,
    )


def can_request_identity_disclosure(user, ledger_entry):
    """
    Campus Treasurers and their assistants may request identity
    disclosure for a transaction belonging to their campus.
    """
    if is_finance_staff(user):
        return True

    account = ledger_entry.account

    if account.scope == FinancialAccount.Scope.OVERALL:
        return False

    if account.scope == FinancialAccount.Scope.CAMPUS:
        campus_id = account.campus_id

    elif account.scope == FinancialAccount.Scope.DEPARTMENT:
        campus_id = account.department_unit.campus_id

    else:
        return False

    if campus_id is None:
        return False

    return has_any_leadership_role(
        user,
        [
            LeadershipAppointment.Role.CAMPUS_TREASURER,
            LeadershipAppointment.Role.CAMPUS_ASSISTANT_TREASURER,
        ],
        scope=LeadershipAppointment.Scope.CAMPUS,
        campus_id=campus_id,
    )