from django.db.models import Q
from django.utils import timezone

from rest_framework.exceptions import PermissionDenied

from apps.accounts.leadership_models import LeadershipAppointment


OVERALL_REVIEW_ROLES = {
    LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
    LeadershipAppointment.Role.OVERALL_CHURCH_CLERK,
}


def active_appointments(user):
    today = timezone.localdate()

    return LeadershipAppointment.objects.filter(
        user=user,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    )


def is_overall_reviewer(user):
    if not user or not user.is_authenticated:
        return False

    if user.is_staff or user.is_superuser:
        return True

    return active_appointments(user).filter(
        role__in=OVERALL_REVIEW_ROLES,
        scope=LeadershipAppointment.Scope.OVERALL,
        campus__isnull=True,
    ).exists()


def review_filter_for(user):
    if not user or not user.is_authenticated:
        return Q(pk__in=[])

    if user.is_staff or user.is_superuser:
        return Q()

    appointments = active_appointments(user)

    # Overall reviewers can review applications across all campuses
    # and affiliation categories.
    if appointments.filter(
        role__in=OVERALL_REVIEW_ROLES,
        scope=LeadershipAppointment.Scope.OVERALL,
        campus__isnull=True,
    ).exists():
        return Q()

    review_filter = Q(pk__in=[])

    for appointment in appointments:
        if (
            appointment.role == LeadershipAppointment.Role.CAMPUS_CLERK
            and appointment.scope == LeadershipAppointment.Scope.CAMPUS
            and appointment.campus_id
        ):
            review_filter |= Q(
                requested_affiliation="STUDENT",
                church_campus_id=appointment.campus_id,
            )

        elif (
            appointment.role == LeadershipAppointment.Role.CAMPUS_ELDER
            and appointment.scope == LeadershipAppointment.Scope.CAMPUS
            and appointment.campus_id
        ):
            review_filter |= Q(
                requested_affiliation="ASSOCIATE",
                previous_campus_id=appointment.campus_id,
            )

    return review_filter


def require_application_reviewer(user, application):
    if not user or not user.is_authenticated:
        raise PermissionDenied(
            "Authentication is required to review applications."
        )

    if application.profile.user_id == user.id:
        raise PermissionDenied(
            "You cannot review your own affiliation application."
        )

    if user.is_staff or user.is_superuser:
        return

    if is_overall_reviewer(user):
        return

    appointments = active_appointments(user)
    affiliation_type = application.requested_affiliation

    if affiliation_type == "STUDENT":
        allowed = appointments.filter(
            role=LeadershipAppointment.Role.CAMPUS_CLERK,
            scope=LeadershipAppointment.Scope.CAMPUS,
            campus_id=application.church_campus_id,
        ).exists()

    elif affiliation_type == "ASSOCIATE":
        allowed = appointments.filter(
            role=LeadershipAppointment.Role.CAMPUS_ELDER,
            scope=LeadershipAppointment.Scope.CAMPUS,
            campus_id=application.previous_campus_id,
        ).exists()

    else:
        allowed = False

    if not allowed:
        raise PermissionDenied(
            "You do not have permission to review this application."
        )