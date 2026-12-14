from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import AffiliationApplication
from apps.accounts.services import (
    approve_affiliation_application,
    mark_affiliation_application_under_review,
    decline_affiliation_application,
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
            raise DRFValidationError(
                "This application is no longer awaiting a decision."
            )

        return application

class MarkApplicationUnderReviewView(ApplicationReviewActionView):
    @transaction.atomic
    def post(self, request, application_id):
        application = self.get_application(application_id)

        try:
            application = mark_affiliation_application_under_review(
                application=application,
                reviewer=request.user,
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
            )

        return Response(
            {
                "detail": "Application moved under review.",
                "application": ApplicationReviewSerializer(
                    application
                ).data,
            },
            status=status.HTTP_200_OK,
        )

class ApproveApplicationView(ApplicationReviewActionView):

    @transaction.atomic
    def post(self, request, application_id):
        application = self.get_application(application_id)

        serializer = ApprovalDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            (
                application,
                affiliation,
                selected_year_group,
            ) = approve_affiliation_application(
                application=application,
                reviewer=request.user,
                year_group=serializer.validated_data.get("year_group"),
                decision_note=serializer.validated_data.get(
                    "decision_note", ""
                ),
            )

        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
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

        try:
            application = decline_affiliation_application(
                application=application,
                reviewer=request.user,
                decision_note=serializer.validated_data["decision_note"],
            )

        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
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