
from rest_framework import serializers

from apps.accounts.models import Affiliation, YearGroupAssignment


class AffiliationSerializer(serializers.ModelSerializer):
    affiliation_type_display = serializers.CharField(
        source="get_affiliation_type_display",
        read_only=True,
    )
    campus_name = serializers.CharField(
        source="campus.name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = Affiliation
        fields = [
            "id",
            "affiliation_type",
            "affiliation_type_display",
            "campus",
            "campus_name",
            "is_active",
            "start_date",
            "end_date",
            "notes",
            "created_at",
        ]


class YearGroupAssignmentSerializer(serializers.ModelSerializer):
    year_group_name = serializers.CharField(
        source="year_group.name",
        read_only=True,
    )
    assigned_by_name = serializers.SerializerMethodField()

    class Meta:
        model = YearGroupAssignment
        fields = [
            "id",
            "year_group",
            "year_group_name",
            "assigned_by",
            "assigned_by_name",
            "assigned_at",
            "effective_from",
            "effective_until",
            "is_current",
            "reason",
        ]

    def get_assigned_by_name(self, obj):
        return obj.assigned_by.get_full_name() or obj.assigned_by.username
