from django.db.models import Q

from rest_framework import generics, serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied

from apps.accounts.audit_models import (
    AffiliationApplicationAuditEvent,
    LeadershipAppointmentAuditEvent,
)

from apps.accounts.leadership_models import LeadershipAppointment

from .review_permissions import (
    active_appointments,
    is_overall_reviewer,
    review_filter_for,
)


class AffiliationAuditEventSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(
        source="actor.get_full_name",
        read_only=True,
    )

    actor_email = serializers.EmailField(
        source="actor.email",
        read_only=True,
    )

    applicant_name = serializers.CharField(
        source="application.profile.user.get_full_name",
        read_only=True,
    )

    application_type = serializers.CharField(
        source="application.requested_affiliation",
        read_only=True,
    )

    class Meta:
        model = AffiliationApplicationAuditEvent

        fields = [
            "id",
            "application",
            "applicant_name",
            "application_type",
            "actor",
            "actor_name",
            "actor_email",
            "action",
            "previous_status",
            "new_status",
            "reason",
            "details",
            "created_at",
        ]

        read_only_fields = fields


class LeadershipAuditEventSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(
        source="actor.get_full_name",
        read_only=True,
    )

    actor_email = serializers.EmailField(
        source="actor.email",
        read_only=True,
    )

    appointee_name = serializers.CharField(
        source="appointment.user.get_full_name",
        read_only=True,
    )

    class Meta:
        model = LeadershipAppointmentAuditEvent

        fields = [
            "id",
            "appointment",
            "appointee_name",
            "actor",
            "actor_name",
            "actor_email",
            "action",
            "reason",
            "before_state",
            "after_state",
            "created_at",
        ]

        read_only_fields = fields


class AffiliationAuditHistoryView(generics.ListAPIView):
    serializer_class = AffiliationAuditEventSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user

        if not is_overall_reviewer(user):
            appointments = active_appointments(user)

            can_review = appointments.filter(
                Q(
                    role=LeadershipAppointment.Role.CAMPUS_CLERK,
                    scope=LeadershipAppointment.Scope.CAMPUS,
                    campus__isnull=False,
                )
                | Q(
                    role=LeadershipAppointment.Role.CAMPUS_ELDER,
                    scope=LeadershipAppointment.Scope.CAMPUS,
                    campus__isnull=False,
                )
            ).exists()

            if not can_review:
                raise PermissionDenied(
                    "You are not authorised to access affiliation audit history."
                )

            from apps.accounts.models import AffiliationApplication

            allowed_applications = AffiliationApplication.objects.filter(
                review_filter_for(user)
            ).values("pk")

            queryset = AffiliationApplicationAuditEvent.objects.filter(
                application_id__in=allowed_applications
            )

        else:
            queryset = AffiliationApplicationAuditEvent.objects.all()

        queryset = queryset.select_related(
            "actor",
            "application__profile__user",
        )

        search = self.request.query_params.get("search", "").strip()
        action = self.request.query_params.get("action", "").strip()
        application_type = (
            self.request.query_params.get("application_type", "").strip()
        )

        if search:
            queryset = queryset.filter(
                Q(application__profile__user__first_name__icontains=search)
                | Q(application__profile__user__last_name__icontains=search)
                | Q(application__profile__user__email__icontains=search)
                | Q(application__profile__user__phone__icontains=search)
                | Q(reason__icontains=search)
            )

        if action:
            queryset = queryset.filter(action=action)

        if application_type:
            queryset = queryset.filter(
                application__requested_affiliation=application_type
            )

        return queryset.order_by("-created_at", "-id")


class LeadershipAuditHistoryView(generics.ListAPIView):
    """
    Legacy church leadership appointment audit.

    Intentionally restricted to technical administrators and
    Overall Head Elders. Department appointment history has its
    own separately scoped endpoint.
    """

    serializer_class = LeadershipAuditEventSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user

        if not (
            user.is_staff
            or user.is_superuser
            or LeadershipAppointment.objects.filter(
                user=user,
                is_active=True,
                role=LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
                scope=LeadershipAppointment.Scope.OVERALL,
                campus__isnull=True,
            ).exists()
        ):
            raise PermissionDenied(
                "You cannot access leadership appointment audit history."
            )

        queryset = (
            LeadershipAppointmentAuditEvent.objects
            .select_related(
                "actor",
                "appointment__user",
            )
        )

        search = self.request.query_params.get("search", "").strip()
        action = self.request.query_params.get("action", "").strip()

        if search:
            queryset = queryset.filter(
                Q(appointment__user__first_name__icontains=search)
                | Q(appointment__user__last_name__icontains=search)
                | Q(appointment__user__email__icontains=search)
                | Q(reason__icontains=search)
            )

        if action:
            queryset = queryset.filter(action=action)

        return queryset.order_by("-created_at", "-id")