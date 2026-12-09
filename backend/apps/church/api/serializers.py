
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.accounts.models import User
from apps.church.models import (
    Campus,
    Department,
    DepartmentUnit,
    DepartmentLeadershipAppointment,
)


class CampusSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Campus
        fields = (
            "id",
            "name",
            "code",
        )


class DepartmentUnitSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(
        source="department.name",
        read_only=True,
    )

    campus_details = CampusSummarySerializer(
        source="campus",
        read_only=True,
    )

    class Meta:
        model = DepartmentUnit
        fields = (
            "id",
            "department",
            "department_name",
            "scope",
            "campus",
            "campus_details",
            "description",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "created_at",
            "updated_at",
        )

    def validate(self, attrs):
        instance = self.instance or DepartmentUnit()

        for field, value in attrs.items():
            setattr(instance, field, value)

        try:
            instance.full_clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                getattr(exc, "message_dict", exc.messages)
            )

        return attrs


class DepartmentSerializer(serializers.ModelSerializer):
    units = DepartmentUnitSerializer(
        many=True,
        read_only=True,
    )

    class Meta:
        model = Department
        fields = (
            "id",
            "name",
            "description",
            "display_order",
            "is_active",
            "units",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "created_at",
            "updated_at",
        )


class DepartmentLeadershipAppointmentSerializer(
    serializers.ModelSerializer
):
    user_email = serializers.EmailField(
        source="user.email",
        read_only=True,
    )

    user_full_name = serializers.SerializerMethodField()

    appointed_by_email = serializers.EmailField(
        source="appointed_by.email",
        read_only=True,
    )

    department_name = serializers.CharField(
        source="department_unit.department.name",
        read_only=True,
    )

    department_scope = serializers.CharField(
        source="department_unit.scope",
        read_only=True,
    )

    campus_name = serializers.CharField(
        source="department_unit.campus.name",
        read_only=True,
        allow_null=True,
    )

    is_current = serializers.BooleanField(read_only=True)

    class Meta:
        model = DepartmentLeadershipAppointment
        fields = (
            "id",
            "department_unit",
            "department_name",
            "department_scope",
            "campus_name",
            "user",
            "user_email",
            "user_full_name",
            "role",
            "appointed_by",
            "appointed_by_email",
            "starts_on",
            "ends_on",
            "is_active",
            "is_current",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "appointed_by",
            "is_active",
            "created_at",
            "updated_at",
        )

    def get_user_full_name(self, obj):
        return obj.user.get_full_name().strip() or obj.user.email

    def validate_user(self, user):
        if not user.is_active:
            raise serializers.ValidationError(
                "An inactive user cannot receive a department appointment."
            )

        return user

    def validate(self, attrs):
        instance = self.instance or DepartmentLeadershipAppointment()

        for field, value in attrs.items():
            setattr(instance, field, value)

        try:
            instance.full_clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                getattr(exc, "message_dict", exc.messages)
            )

        return attrs

    def create(self, validated_data):
        request = self.context["request"]

        appointment = DepartmentLeadershipAppointment(
            **validated_data,
            appointed_by=request.user,
        )

        appointment.full_clean()
        appointment.save()

        return appointment
