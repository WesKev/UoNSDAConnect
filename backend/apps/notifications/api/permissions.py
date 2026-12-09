
from django.db.models import Q
from django.utils import timezone

from rest_framework.exceptions import PermissionDenied

from apps.accounts.leadership_models import LeadershipAppointment
from apps.notifications.models import NotificationAudience


OVERALL_BROADCAST_ROLES = {
    LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
    LeadershipAppointment.Role.OVERALL_CHURCH_CLERK,
}

CAMPUS_BROADCAST_ROLES = {
    LeadershipAppointment.Role.CAMPUS_ELDER,
    LeadershipAppointment.Role.CAMPUS_CLERK,
    LeadershipAppointment.Role.CAMPUS_HEAD_ELDER,
}

OVERALL_ASSOCIATE_ROLE = (
    LeadershipAppointment.Role.OVERALL_ASSOCIATE_HEAD
)

CAMPUS_ASSOCIATE_ROLE = (
    LeadershipAppointment.Role.CAMPUS_ASSOCIATE_HEAD
)


def active_appointments(user):
    today = timezone.localdate()

    return LeadershipAppointment.objects.filter(
        user=user,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    )


def can_publish_to_audiences(user, audiences):
    if user.is_superuser or user.is_staff:
        return

    appointments = list(active_appointments(user))

    if not appointments:
        raise PermissionDenied(
            "An active authorised leadership appointment is required."
        )

    # Overall Head Elder and Overall Church Clerk may publish
    # to any permitted audience.
    has_overall_broadcast_authority = any(
        appointment.role in OVERALL_BROADCAST_ROLES
        and appointment.scope == LeadershipAppointment.Scope.OVERALL
        and appointment.campus_id is None
        for appointment in appointments
    )

    if has_overall_broadcast_authority:
        return

    # Overall Associate Head is restricted to all Associates.
    has_overall_associate_authority = any(
        appointment.role == OVERALL_ASSOCIATE_ROLE
        and appointment.scope == LeadershipAppointment.Scope.OVERALL
        and appointment.campus_id is None
        for appointment in appointments
    )

    if has_overall_associate_authority:
        for audience in audiences:
            if (
                audience["audience_type"]
                != NotificationAudience.Type.AFFILIATION
                or audience.get("affiliation_type") != "ASSOCIATE"
            ):
                raise PermissionDenied(
                    "The Overall Associate Head may notify Associates only."
                )
        return

    campus_authorised = [
        appointment
        for appointment in appointments
        if appointment.scope == LeadershipAppointment.Scope.CAMPUS
        and appointment.campus_id is not None
    ]

    if not campus_authorised:
        raise PermissionDenied(
            "You do not have permission to publish this notification."
        )

    for audience in audiences:
        kind = audience["audience_type"]

        # DRF may supply a Campus instance or an integer ID.
        campus = audience.get("campus")
        campus_id = getattr(campus, "pk", campus)

        affiliation = audience.get("affiliation_type")

        allowed = False

        for appointment in campus_authorised:
            if appointment.role in CAMPUS_BROADCAST_ROLES:
                allowed_types = {
                    NotificationAudience.Type.CAMPUS,
                    NotificationAudience.Type.CAMPUS_AFFILIATION,
                    NotificationAudience.Type.CAMPUS_GENDER,
                    NotificationAudience.Type.CAMPUS_LEADERSHIP_ROLE,
                }

                if (
                    kind in allowed_types
                    and campus_id == appointment.campus_id
                ):
                    allowed = True
                    break

            if appointment.role == CAMPUS_ASSOCIATE_ROLE:
                if (
                    kind == NotificationAudience.Type.CAMPUS_AFFILIATION
                    and affiliation == "ASSOCIATE"
                    and campus_id == appointment.campus_id
                ):
                    allowed = True
                    break

        if not allowed:
            raise PermissionDenied(
                "Your appointment does not permit this audience or campus."
            )
