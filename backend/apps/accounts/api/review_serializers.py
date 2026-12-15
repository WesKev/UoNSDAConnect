from rest_framework import serializers

from apps.accounts.models import AffiliationApplication
from apps.church.models import YearGroup


class ApplicationReviewSerializer(serializers.ModelSerializer):
    applicant_first_name = serializers.CharField(
        source="profile.user.first_name",
        read_only=True,
    )

    applicant_last_name = serializers.CharField(
        source="profile.user.last_name",
        read_only=True,
    )

    applicant_email = serializers.EmailField(
        source="profile.user.email",
        read_only=True,
    )

    applicant_phone = serializers.CharField(
        source="profile.user.phone",
        read_only=True,
    )

    gender_category = serializers.CharField(
        source="profile.gender_category",
        read_only=True,
    )

    church_campus_name = serializers.CharField(
        source="church_campus.name",
        read_only=True,
        allow_null=True,
    )

    study_campus_name = serializers.CharField(
        source="study_campus.name",
        read_only=True,
        allow_null=True,
    )

    other_study_campus = serializers.CharField(
        read_only=True,
    )

    previous_campus_name = serializers.CharField(
        source="previous_campus.name",
        read_only=True,
        allow_null=True,
    )

    requested_year_group_name = serializers.CharField(
        source="requested_year_group.name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = AffiliationApplication

        fields = [
            "id",
            "requested_affiliation",
            "status",

            "applicant_first_name",
            "applicant_last_name",
            "applicant_email",
            "applicant_phone",
            "gender_category",

            "church_campus",
            "church_campus_name",

            "study_campus",
            "study_campus_name",
            "other_study_campus",

            "previous_campus",
            "previous_campus_name",

            "requested_year_group",
            "requested_year_group_name",

            "graduation_year",
            "additional_information",
            "decision_note",

            "submitted_at",
            "reviewed_at",
            "created_at",
        ]

        read_only_fields = fields


class ApprovalDecisionSerializer(serializers.Serializer):
    year_group = serializers.PrimaryKeyRelatedField(
        queryset=YearGroup.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )

    decision_note = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=2000,
    )


class DeclineDecisionSerializer(serializers.Serializer):
    decision_note = serializers.CharField(
        required=True,
        allow_blank=False,
        max_length=2000,
    )