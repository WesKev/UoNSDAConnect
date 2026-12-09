
from datetime import timedelta

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import (
    Affiliation,
    AffiliationApplication,
    YearGroupAssignment,
)
from .review_permissions import (
    require_application_reviewer,
    review_filter_for,
)
from .review_serializers import (
    ApplicationReviewSerializer,
    ApprovalDecisionSerializer,
    DeclineDecisionSerializer,
)


class ApplicationReviewQueueView(generics.ListAPIView):
    serializer_class = ApplicationReviewSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            AffiliationApplication.objects
            .filter(
                review_filter_for(self.request.user),
                status__in=["SUBMITTED", "UNDER_REVIEW"],
            )
            .select_related(
                "profile__user",
                "church_campus",
                "study_campus",
                "previous_campus",
                "requested_year_group",
            )
            .order_by("submitted_at", "created_at")
            .distinct()
        )


class ApplicationReviewActionView(APIView):
    permission_classes = [IsAuthenticated]

    def get_application(self, application_id):
        application = get_object_or_404(
            AffiliationApplication.objects.select_for_update().select_related(
                "profile__user",
                "church_campus",
                "study_campus",
                "previous_campus",
                "requested_year_group",
            ),
            pk=application_id,
        )

        require_application_reviewer(self.request.user, application)

        if application.status not in {"SUBMITTED", "UNDER_REVIEW"}:
            from rest_framework.exceptions import ValidationError

            raise ValidationError(
                "This application is no longer awaiting a decision."
            )

        return application


class ApproveApplicationView(ApplicationReviewActionView):

    @transaction.atomic
    def post(self, request, application_id):
        application = self.get_application(application_id)

        serializer = ApprovalDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        affiliation_type = application.requested_affiliation
        selected_year_group = serializer.validated_data.get("year_group")
        decision_note = serializer.validated_data.get("decision_note", "")

        if affiliation_type == "STUDENT":
            selected_year_group = (
                selected_year_group or application.requested_year_group
            )

            if selected_year_group is None:
                return Response(
                    {
                        "detail": (
                            "Select a Year Group before approving this "
                            "student application."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        elif selected_year_group is not None:
            return Response(
                {
                    "detail": (
                        "A Year Group can only be assigned to a student."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing_affiliation = Affiliation.objects.filter(
            profile=application.profile,
            affiliation_type=affiliation_type,
            is_active=True,
        ).exists()

        if existing_affiliation:
            return Response(
                {
                    "detail": (
                        "The applicant already has an active affiliation "
                        "of this type."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if affiliation_type == "PASTOR":
            campus = None
        elif affiliation_type == "ASSOCIATE":
            campus = application.previous_campus
        else:
            campus = application.church_campus

        today = timezone.localdate()

        affiliation = Affiliation(
            profile=application.profile,
            affiliation_type=affiliation_type,
            campus=campus,
            is_active=True,
            start_date=today,
            notes=f"Approved from application #{application.pk}.",
        )
        affiliation.full_clean()
        affiliation.save()

        if affiliation_type == "STUDENT":
            current_assignment = (
                YearGroupAssignment.objects
                .select_for_update()
                .filter(
                    profile=application.profile,
                    is_current=True,
                )
                .first()
            )

            if current_assignment:
                current_assignment.is_current = False
                current_assignment.effective_until = today
                current_assignment.save(
                    update_fields=["is_current", "effective_until"]
                )

            assignment = YearGroupAssignment(
                profile=application.profile,
                year_group=selected_year_group,
                assigned_by=request.user,
                effective_from=today,
                is_current=True,
                reason=f"Approved from application #{application.pk}.",
            )
            assignment.full_clean()
            assignment.save()

        application.status = "APPROVED"
        application.reviewed_by = request.user
        application.reviewed_at = timezone.now()
        application.decision_note = decision_note
        application.full_clean()
        application.save(
            update_fields=[
                "status",
                "reviewed_by",
                "reviewed_at",
                "decision_note",
                "updated_at",
            ]
        )

        return Response(
            {
                "detail": "Application approved successfully.",
                "application": ApplicationReviewSerializer(
                    application
                ).data,
                "affiliation_id": affiliation.pk,
                "year_group": (
                    selected_year_group.name
                    if selected_year_group
                    else None
                ),
            },
            status=status.HTTP_200_OK,
        )


class DeclineApplicationView(ApplicationReviewActionView):

    @transaction.atomic
    def post(self, request, application_id):
        application = self.get_application(application_id)

        serializer = DeclineDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        application.status = "DECLINED"
        application.reviewed_by = request.user
        application.reviewed_at = timezone.now()
        application.decision_note = serializer.validated_data[
            "decision_note"
        ]

        application.full_clean()
        application.save(
            update_fields=[
                "status",
                "reviewed_by",
                "reviewed_at",
                "decision_note",
                "updated_at",
            ]
        )

        return Response(
            {
                "detail": "Application declined.",
                "application": ApplicationReviewSerializer(
                    application
                ).data,
            },
            status=status.HTTP_200_OK,
        )
