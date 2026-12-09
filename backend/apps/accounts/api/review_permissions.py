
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


def review_filter_for(user):
    appointments = active_appointments(user)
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

        elif (
            appointment.role in OVERALL_REVIEW_ROLES
            and appointment.scope == LeadershipAppointment.Scope.OVERALL
            and appointment.campus_id is None
        ):
            review_filter |= Q(
                requested_affiliation__in=[
                    "PATRON",
                    "MATRON",
                    "PASTOR",
                ]
            )

    return review_filter


def require_application_reviewer(user, application):
    if application.profile.user_id == user.id:
        raise PermissionDenied(
            "You cannot review your own affiliation application."
        )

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

    elif affiliation_type in {"PATRON", "MATRON", "PASTOR"}:
        allowed = appointments.filter(
            role__in=OVERALL_REVIEW_ROLES,
            scope=LeadershipAppointment.Scope.OVERALL,
            campus__isnull=True,
        ).exists()

    else:
        allowed = False

    if not allowed:
        raise PermissionDenied(
            "You do not have permission to review this application."
        )
