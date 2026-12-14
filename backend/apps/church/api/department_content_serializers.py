from rest_framework import serializers

from apps.church.models import DepartmentUnit
from apps.church.department_content_models import (
    DepartmentProgramme,
    DepartmentAnnouncement,
    DepartmentSuggestion,
    DepartmentChatMessage,
)


class DepartmentContentAuthorMixin:
    def get_author_photo(self, user, request):
        try:
            photo = user.member_profile.profile_photo
        except Exception:
            photo = None

        if not photo:
            return None

        try:
            url = photo.url
            return request.build_absolute_uri(url) if request else url
        except Exception:
            return None


class DepartmentProgrammeSerializer(
    DepartmentContentAuthorMixin,
    serializers.ModelSerializer,
):
    added_by = serializers.SerializerMethodField()
    added_by_photo = serializers.SerializerMethodField()
    department_name = serializers.CharField(
        source="department_unit.department.name",
        read_only=True,
    )
    scope = serializers.CharField(
        source="department_unit.scope",
        read_only=True,
    )
    campus_name = serializers.CharField(
        source="department_unit.campus.name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = DepartmentProgramme
        fields = (
            "id",
            "department_unit",
            "department_name",
            "scope",
            "campus_name",
            "title",
            "description",
            "date",
            "venue",
            "added_by",
            "added_by_photo",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "department_name",
            "scope",
            "campus_name",
            "added_by",
            "added_by_photo",
            "created_at",
            "updated_at",
        )

    def get_added_by(self, obj):
        return obj.created_by.get_full_name().strip() or obj.created_by.email

    def get_added_by_photo(self, obj):
        return self.get_author_photo(
            obj.created_by,
            self.context.get("request"),
        )


class DepartmentAnnouncementSerializer(
    DepartmentContentAuthorMixin,
    serializers.ModelSerializer,
):
    added_by = serializers.SerializerMethodField()
    added_by_photo = serializers.SerializerMethodField()
    department_name = serializers.CharField(
        source="department_unit.department.name",
        read_only=True,
    )
    scope = serializers.CharField(
        source="department_unit.scope",
        read_only=True,
    )
    campus_name = serializers.CharField(
        source="department_unit.campus.name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = DepartmentAnnouncement
        fields = (
            "id",
            "department_unit",
            "department_name",
            "scope",
            "campus_name",
            "title",
            "message",
            "added_by",
            "added_by_photo",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "department_name",
            "scope",
            "campus_name",
            "added_by",
            "added_by_photo",
            "created_at",
            "updated_at",
        )

    def get_added_by(self, obj):
        return obj.created_by.get_full_name().strip() or obj.created_by.email

    def get_added_by_photo(self, obj):
        return self.get_author_photo(
            obj.created_by,
            self.context.get("request"),
        )


class DepartmentSuggestionSerializer(
    DepartmentContentAuthorMixin,
    serializers.ModelSerializer,
):
    submitted_by = serializers.SerializerMethodField()
    submitted_by_photo = serializers.SerializerMethodField()
    responded_by = serializers.SerializerMethodField()
    responded_by_photo = serializers.SerializerMethodField()
    department_name = serializers.CharField(
        source="department.name",
        read_only=True,
    )

    class Meta:
        model = DepartmentSuggestion
        fields = (
            "id",
            "department",
            "department_name",
            "type",
            "subject",
            "message",
            "submitted_by",
            "submitted_by_photo",
            "submitted_at",
            "status",
            "response",
            "responded_by",
            "responded_by_photo",
            "responded_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "department_name",
            "submitted_by",
            "submitted_by_photo",
            "submitted_at",
            "status",
            "response",
            "responded_by",
            "responded_by_photo",
            "responded_at",
            "updated_at",
        )

    def get_submitted_by(self, obj):
        return obj.submitted_by.get_full_name().strip() or obj.submitted_by.email

    def get_submitted_by_photo(self, obj):
        return self.get_author_photo(
            obj.submitted_by,
            self.context.get("request"),
        )

    def get_responded_by(self, obj):
        if not obj.responded_by:
            return None
        return obj.responded_by.get_full_name().strip() or obj.responded_by.email

    def get_responded_by_photo(self, obj):
        if not obj.responded_by:
            return None
        return self.get_author_photo(
            obj.responded_by,
            self.context.get("request"),
        )


class DepartmentSuggestionResponseSerializer(serializers.Serializer):
    response = serializers.CharField(
        allow_blank=False,
        trim_whitespace=True,
    )


class DepartmentChatMessageSerializer(
    DepartmentContentAuthorMixin,
    serializers.ModelSerializer,
):
    sender = serializers.SerializerMethodField()
    sender_photo = serializers.SerializerMethodField()

    class Meta:
        model = DepartmentChatMessage
        fields = (
            "id",
            "department_unit",
            "message",
            "sender",
            "sender_photo",
            "created_at",
        )
        read_only_fields = (
            "id",
            "department_unit",
            "sender",
            "sender_photo",
            "created_at",
        )

    def get_sender(self, obj):
        return obj.author.get_full_name().strip() or obj.author.email

    def get_sender_photo(self, obj):
        return self.get_author_photo(
            obj.author,
            self.context.get("request"),
        )


class DepartmentUnitOverviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = DepartmentUnit
        fields = ("id", "description")
        read_only_fields = ("id",)