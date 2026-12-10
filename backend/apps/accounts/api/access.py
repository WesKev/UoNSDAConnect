from django.db.models import Q
from django.utils import timezone

from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.models import (
    DepartmentLeadershipAppointment,
    YearGroupLeadershipAppointment,
    YearGroupManagementGrant,
)


def build_account_access(user):
    today = timezone.localdate()

    is_admin = user.is_staff or user.is_superuser

    # ---------------------------------------------------------
    # Current overall and campus leadership appointments
    # ---------------------------------------------------------

    leadership_appointments = list(
        LeadershipAppointment.objects.filter(
            user=user,
            is_active=True,
            starts_on__lte=today,
        )
        .filter(
            Q(ends_on__isnull=True) | Q(ends_on__gte=today)
        )
        .select_related("campus")
        .order_by("scope", "role")
    )

    # ---------------------------------------------------------
    # Current department leadership appointments
    # ---------------------------------------------------------

    department_appointments = list(
        DepartmentLeadershipAppointment.objects.filter(
            user=user,
            is_active=True,
            starts_on__lte=today,
            department_unit__is_active=True,
            department_unit__department__is_active=True,
        )
        .filter(
            Q(ends_on__isnull=True) | Q(ends_on__gte=today)
        )
        .select_related(
            "department_unit",
            "department_unit__department",
            "department_unit__campus",
        )
        .order_by(
            "department_unit__department__display_order",
            "department_unit__department__name",
        )
    )

    # ---------------------------------------------------------
    # Leadership administration
    # ---------------------------------------------------------

    can_manage_leadership = is_admin or any(
        appointment.role == LeadershipAppointment.Role.OVERALL_HEAD_ELDER
        and appointment.scope == LeadershipAppointment.Scope.OVERALL
        and appointment.campus_id is None
        for appointment in leadership_appointments
    )

    can_manage_departments = can_manage_leadership

    # ---------------------------------------------------------
    # Year Group management delegation
    # ---------------------------------------------------------

    active_year_group_grant = (
        YearGroupManagementGrant.objects.filter(
            user=user,
            is_active=True,
            starts_on__lte=today,
        )
        .filter(
            Q(ends_on__isnull=True) | Q(ends_on__gte=today)
        )
        .first()
    )

    can_manage_year_groups = (
        can_manage_leadership
        or active_year_group_grant is not None
    )

    # Only administrators and the Overall Head Elder can
    # grant or revoke Year Group management authority.
    can_manage_year_group_grants = can_manage_leadership

    # ---------------------------------------------------------
    # Current Year Group leadership appointments
    # ---------------------------------------------------------

    year_group_appointments = list(
        YearGroupLeadershipAppointment.objects.filter(
            user=user,
            is_active=True,
            starts_on__lte=today,
            year_group__is_active=True,
        )
        .filter(
            Q(ends_on__isnull=True) | Q(ends_on__gte=today)
        )
        .select_related(
            "year_group",
            "campus",
        )
        .order_by(
            "year_group__display_order",
            "year_group__name",
            "scope",
            "role",
        )
    )

    # ---------------------------------------------------------
    # Application review responsibilities
    # ---------------------------------------------------------

    can_review_applications = any(
        (
            appointment.role == LeadershipAppointment.Role.CAMPUS_CLERK
            and appointment.scope == LeadershipAppointment.Scope.CAMPUS
            and appointment.campus_id is not None
        )
        or (
            appointment.role == LeadershipAppointment.Role.CAMPUS_ELDER
            and appointment.scope == LeadershipAppointment.Scope.CAMPUS
            and appointment.campus_id is not None
        )
        or (
            appointment.role in {
                LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
                LeadershipAppointment.Role.OVERALL_CHURCH_CLERK,
            }
            and appointment.scope == LeadershipAppointment.Scope.OVERALL
            and appointment.campus_id is None
        )
        for appointment in leadership_appointments
    )

    # ---------------------------------------------------------
    # Finance access
    # ---------------------------------------------------------

    overall_finance_roles = {
        LeadershipAppointment.Role.OVERALL_TREASURER,
        LeadershipAppointment.Role.OVERALL_ASSISTANT_TREASURER,
        LeadershipAppointment.Role.OVERALL_FINANCE_ELDER,
        LeadershipAppointment.Role.OVERALL_FINANCE_VIEWER,
        LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
        LeadershipAppointment.Role.OVERALL_HEAD_ELDER_LIAISON,
        LeadershipAppointment.Role.OVERALL_HEAD_ELDER_ADMINISTRATION,
    }

    campus_finance_roles = {
        LeadershipAppointment.Role.CAMPUS_TREASURER,
        LeadershipAppointment.Role.CAMPUS_ASSISTANT_TREASURER,
        LeadershipAppointment.Role.CAMPUS_FINANCE_ELDER,
        LeadershipAppointment.Role.CAMPUS_HEAD_ELDER,
        LeadershipAppointment.Role.CAMPUS_HEAD_ELDER_ASSISTANT,
    }

    has_overall_finance_access = any(
        appointment.scope == LeadershipAppointment.Scope.OVERALL
        and appointment.campus_id is None
        and appointment.role in overall_finance_roles
        for appointment in leadership_appointments
    )

    has_campus_finance_access = any(
        appointment.scope == LeadershipAppointment.Scope.CAMPUS
        and appointment.campus_id is not None
        and appointment.role in campus_finance_roles
        for appointment in leadership_appointments
    )

    can_view_financial_accounts = (
        is_admin
        or has_overall_finance_access
        or has_campus_finance_access
        or bool(department_appointments)
    )

    can_view_overall_contributions = (
        is_admin or has_overall_finance_access
    )

    can_manage_finance = is_admin or any(
        appointment.scope == LeadershipAppointment.Scope.OVERALL
        and appointment.campus_id is None
        and appointment.role == LeadershipAppointment.Role.OVERALL_TREASURER
        for appointment in leadership_appointments
    )

    # ---------------------------------------------------------
    # Return the account's access information
    # ---------------------------------------------------------

    return {
        # Departments
        "can_view_departments": True,
        "can_manage_departments": can_manage_departments,

        # Year Groups
        "can_view_year_groups": True,
        "can_manage_year_groups": can_manage_year_groups,
        "can_manage_year_group_grants": can_manage_year_group_grants,

        "year_group_management_grant": (
            {
                "id": active_year_group_grant.id,
                "starts_on": active_year_group_grant.starts_on,
                "ends_on": active_year_group_grant.ends_on,
            }
            if active_year_group_grant
            else None
        ),

        # Leadership
        "can_view_leadership": (
            bool(leadership_appointments)
            or can_review_applications
            or can_manage_leadership
        ),
        "can_manage_leadership": can_manage_leadership,
        "can_review_applications": can_review_applications,

        # Finance
        "can_view_financial_accounts": can_view_financial_accounts,
        "can_view_overall_contributions": can_view_overall_contributions,
        "can_manage_finance": can_manage_finance,

        # Overall and campus leadership appointments
        "leadership_appointments": [
            {
                "id": appointment.id,
                "role": appointment.role,
                "role_name": appointment.get_role_display(),
                "scope": appointment.scope,
                "campus_id": appointment.campus_id,
                "campus_name": (
                    appointment.campus.name
                    if appointment.campus_id
                    else None
                ),
                "starts_on": appointment.starts_on,
                "ends_on": appointment.ends_on,
            }
            for appointment in leadership_appointments
        ],

        # Department appointments
        "department_appointments": [
            {
                "id": appointment.id,
                "role": appointment.role,
                "role_name": appointment.get_role_display(),
                "department_id": appointment.department_unit.department_id,
                "department_name": appointment.department_unit.department.name,
                "unit_id": appointment.department_unit_id,
                "scope": appointment.department_unit.scope,
                "campus_id": appointment.department_unit.campus_id,
                "campus_name": (
                    appointment.department_unit.campus.name
                    if appointment.department_unit.campus_id
                    else None
                ),
                "starts_on": appointment.starts_on,
                "ends_on": appointment.ends_on,
            }
            for appointment in department_appointments
        ],

        # Year Group appointments
        "year_group_appointments": [
            {
                "id": appointment.id,
                "year_group_id": appointment.year_group_id,
                "year_group_name": appointment.year_group.name,
                "role": appointment.role,
                "role_name": appointment.get_role_display(),
                "scope": appointment.scope,
                "campus_id": appointment.campus_id,
                "campus_name": (
                    appointment.campus.name
                    if appointment.campus_id
                    else None
                ),
                "starts_on": appointment.starts_on,
                "ends_on": appointment.ends_on,
            }
            for appointment in year_group_appointments
        ],
    }