from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.church.models import Department, DepartmentUnit
from apps.church.department_content_models import (
    DepartmentProgramme,
    DepartmentAnnouncement,
    DepartmentSuggestion,
    DepartmentChatMessage,
)
from apps.church.department_content_permissions import (
    can_manage_department_unit,
    can_access_department_chat,
    can_respond_to_department_suggestions,
)

from .department_content_serializers import (
    DepartmentProgrammeSerializer,
    DepartmentAnnouncementSerializer,
    DepartmentSuggestionSerializer,
    DepartmentSuggestionResponseSerializer,
    DepartmentChatMessageSerializer,
    DepartmentUnitOverviewSerializer,
)


def get_unit_or_404(unit_id):
    return get_object_or_404(
        DepartmentUnit.objects.select_related(
            "department",
            "campus",
        ),
        pk=unit_id,
        is_active=True,
        department__is_active=True,
    )


def require_unit_manager(user, unit):
    if not can_manage_department_unit(user, unit):
        raise PermissionDenied(
            "You are not authorised to manage this department unit."
        )


class DepartmentUnitOverviewView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        unit = get_unit_or_404(pk)
        serializer = DepartmentUnitOverviewSerializer(unit)
        return Response(serializer.data)

    def patch(self, request, pk):
        unit = get_unit_or_404(pk)
        require_unit_manager(request.user, unit)

        serializer = DepartmentUnitOverviewSerializer(
            unit,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serializer.data)


class DepartmentProgrammeListCreateView(generics.ListCreateAPIView):
    serializer_class = DepartmentProgrammeSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        queryset = DepartmentProgramme.objects.select_related(
            "department_unit__department",
            "department_unit__campus",
            "created_by__member_profile",
        ).filter(
            department_unit__is_active=True,
            department_unit__department__is_active=True,
        )

        unit_id = self.request.query_params.get("department_unit")
        department_id = self.request.query_params.get("department")

        if unit_id:
            queryset = queryset.filter(department_unit_id=unit_id)

        if department_id:
            queryset = queryset.filter(
                department_unit__department_id=department_id
            )

        return queryset

    def create(self, request, *args, **kwargs):
        unit_id = request.data.get("department_unit")

        if not unit_id:
            raise ValidationError({
                "department_unit": "This field is required."
            })

        unit = get_unit_or_404(unit_id)
        require_unit_manager(request.user, unit)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        programme = serializer.save(
            department_unit=unit,
            created_by=request.user,
            updated_by=request.user,
        )

        return Response(
            self.get_serializer(programme).data,
            status=status.HTTP_201_CREATED,
        )


class DepartmentProgrammeDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = DepartmentProgrammeSerializer
    permission_classes = [IsAuthenticated]
    queryset = DepartmentProgramme.objects.select_related(
        "department_unit__department",
        "department_unit__campus",
        "created_by__member_profile",
    ).filter(
        department_unit__is_active=True,
        department_unit__department__is_active=True,
    )
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def update(self, request, *args, **kwargs):
        programme = self.get_object()
        require_unit_manager(
            request.user,
            programme.department_unit,
        )
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        programme = self.get_object()
        require_unit_manager(
            request.user,
            programme.department_unit,
        )
        return super().destroy(request, *args, **kwargs)


class DepartmentAnnouncementListCreateView(generics.ListCreateAPIView):
    serializer_class = DepartmentAnnouncementSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        queryset = DepartmentAnnouncement.objects.select_related(
            "department_unit__department",
            "department_unit__campus",
            "created_by__member_profile",
        ).filter(
            department_unit__is_active=True,
            department_unit__department__is_active=True,
        )

        unit_id = self.request.query_params.get("department_unit")
        department_id = self.request.query_params.get("department")

        if unit_id:
            queryset = queryset.filter(department_unit_id=unit_id)

        if department_id:
            queryset = queryset.filter(
                department_unit__department_id=department_id
            )

        return queryset

    def create(self, request, *args, **kwargs):
        unit_id = request.data.get("department_unit")

        if not unit_id:
            raise ValidationError({
                "department_unit": "This field is required."
            })

        unit = get_unit_or_404(unit_id)
        require_unit_manager(request.user, unit)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        announcement = serializer.save(
            department_unit=unit,
            created_by=request.user,
            updated_by=request.user,
        )

        return Response(
            self.get_serializer(announcement).data,
            status=status.HTTP_201_CREATED,
        )


class DepartmentAnnouncementDetailView(
    generics.RetrieveUpdateDestroyAPIView
):
    serializer_class = DepartmentAnnouncementSerializer
    permission_classes = [IsAuthenticated]
    queryset = DepartmentAnnouncement.objects.select_related(
        "department_unit__department",
        "department_unit__campus",
        "created_by__member_profile",
    ).filter(
        department_unit__is_active=True,
        department_unit__department__is_active=True,
    )
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def update(self, request, *args, **kwargs):
        announcement = self.get_object()
        require_unit_manager(
            request.user,
            announcement.department_unit,
        )
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        announcement = self.get_object()
        require_unit_manager(
            request.user,
            announcement.department_unit,
        )
        return super().destroy(request, *args, **kwargs)


class DepartmentSuggestionListCreateView(generics.ListCreateAPIView):
    serializer_class = DepartmentSuggestionSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        queryset = DepartmentSuggestion.objects.select_related(
            "department",
            "submitted_by__member_profile",
            "responded_by__member_profile",
        ).filter(
            department__is_active=True,
        )

        department_id = self.request.query_params.get("department")

        if department_id:
            queryset = queryset.filter(
                department_id=department_id
            )

        return queryset

    def create(self, request, *args, **kwargs):
        department_id = request.data.get("department")

        if not department_id:
            raise ValidationError({
                "department": "This field is required."
            })

        department = get_object_or_404(
            Department,
            pk=department_id,
            is_active=True,
        )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        suggestion = serializer.save(
            department=department,
            submitted_by=request.user,
        )

        return Response(
            self.get_serializer(suggestion).data,
            status=status.HTTP_201_CREATED,
        )


class DepartmentSuggestionRespondView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        suggestion = get_object_or_404(
            DepartmentSuggestion.objects.select_for_update().select_related(
                "department"
            ),
            pk=pk,
            department__is_active=True,
        )

        if not can_respond_to_department_suggestions(
            request.user,
            suggestion.department,
        ):
            raise PermissionDenied(
                "You are not authorised to respond to this department's suggestions."
            )

        if suggestion.status == DepartmentSuggestion.Status.RESPONDED:
            return Response(
                {
                    "detail": "This suggestion has already been responded to."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = DepartmentSuggestionResponseSerializer(
            data=request.data
        )
        serializer.is_valid(raise_exception=True)

        suggestion.response = serializer.validated_data["response"]
        suggestion.status = DepartmentSuggestion.Status.RESPONDED
        suggestion.responded_by = request.user
        suggestion.responded_at = timezone.now()
        suggestion.save()

        return Response(
            DepartmentSuggestionSerializer(
                suggestion,
                context={"request": request},
            ).data
        )


class DepartmentSuggestionReopenView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        suggestion = get_object_or_404(
            DepartmentSuggestion.objects.select_for_update().select_related(
                "department"
            ),
            pk=pk,
            department__is_active=True,
        )

        if not can_respond_to_department_suggestions(
            request.user,
            suggestion.department,
        ):
            raise PermissionDenied(
                "You are not authorised to manage this department's suggestions."
            )

        if suggestion.status == DepartmentSuggestion.Status.PENDING:
            return Response(
                {
                    "detail": "This suggestion is already pending."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        suggestion.status = DepartmentSuggestion.Status.PENDING
        suggestion.response = ""
        suggestion.responded_by = None
        suggestion.responded_at = None
        suggestion.save()

        return Response(
            DepartmentSuggestionSerializer(
                suggestion,
                context={"request": request},
            ).data
        )


class DepartmentChatListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get_unit(self, request):
        unit_id = request.query_params.get("department_unit")

        if not unit_id:
            raise ValidationError({
                "department_unit": "This query parameter is required."
            })

        return get_unit_or_404(unit_id)

    def get(self, request):
        unit = self.get_unit(request)

        if not can_access_department_chat(request.user, unit):
            raise PermissionDenied(
                "You are not authorised as a current member of this department unit's chat."
            )

        messages = DepartmentChatMessage.objects.filter(
            department_unit=unit
        ).select_related(
            "author__member_profile"
        ).order_by("created_at", "id")

        return Response(
            DepartmentChatMessageSerializer(
                messages,
                many=True,
                context={"request": request},
            ).data
        )

    def post(self, request):
        unit_id = request.data.get("department_unit")

        if not unit_id:
            raise ValidationError({
                "department_unit": "This field is required."
            })

        unit = get_unit_or_404(unit_id)

        if not can_access_department_chat(request.user, unit):
            raise PermissionDenied(
                "You are not authorised as a current member of this department unit's chat."
            )

        message = request.data.get("message", "").strip()

        if not message:
            raise ValidationError({
                "message": "A message is required."
            })

        if len(message) > 5000:
            raise ValidationError({
                "message": "Messages cannot exceed 5000 characters."
            })

        chat_message = DepartmentChatMessage.objects.create(
            department_unit=unit,
            author=request.user,
            message=message,
        )

        return Response(
            DepartmentChatMessageSerializer(
                chat_message,
                context={"request": request},
            ).data,
            status=status.HTTP_201_CREATED,
        )