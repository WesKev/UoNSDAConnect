from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from rest_framework import serializers

from apps.accounts.leadership_models import LeadershipAppointment

from apps.church.models import (
    Campus,
    YearGroup,
    YearGroupManagementGrant,
    YearGroupLeadershipAppointment,
    Department,
    DepartmentUnit,
    DepartmentLeadershipAppointment,
)

from apps.church.department_audit_models import (
    DepartmentLeadershipAuditEvent,
)

from apps.church.department_audit_services import (
    department_appointment_snapshot,
    record_department_appointment_event,
)

from .permissions import (
    active_church_leadership,
    is_overall_head_elder,
    is_overall_church_clerk,
)


class CampusSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Campus
        fields = ("id", "name", "code")


# =============================================================
# YEAR GROUPS
# =============================================================

class YearGroupLeadershipAppointmentSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_full_name = serializers.SerializerMethodField()

    appointed_by_email = serializers.EmailField(
        source="appointed_by.email", read_only=True
    )

    year_group_name = serializers.CharField(
        source="year_group.name", read_only=True
    )

    campus_name = serializers.CharField(
        source="campus.name", read_only=True, allow_null=True
    )

    is_current = serializers.BooleanField(read_only=True)

    class Meta:
        model = YearGroupLeadershipAppointment
        fields = (
            "id", "year_group", "year_group_name",
            "user", "user_email", "user_full_name",
            "role", "scope", "campus", "campus_name",
            "appointed_by", "appointed_by_email",
            "starts_on", "ends_on", "is_active",
            "is_current", "notes", "created_at", "updated_at",
        )
        read_only_fields = (
            "appointed_by", "is_active", "created_at", "updated_at",
        )

    def get_user_full_name(self, obj):
        return obj.user.get_full_name().strip() or obj.user.email

    def validate_user(self, user):
        if not user.is_active:
            raise serializers.ValidationError(
                "An inactive user cannot receive a Year Group appointment."
            )
        return user

    def validate(self, attrs):
        instance = self.instance or YearGroupLeadershipAppointment()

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

        appointment = YearGroupLeadershipAppointment(
            **validated_data,
            appointed_by=request.user,
        )

        appointment.full_clean()
        appointment.save()

        return appointment


class YearGroupSerializer(serializers.ModelSerializer):
    leadership_appointments = serializers.SerializerMethodField()

    class Meta:
        model = YearGroup
        fields = (
            "id", "name", "description", "display_order",
            "is_active", "leadership_appointments",
            "created_at", "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")

    def get_leadership_appointments(self, obj):
        today = timezone.localdate()

        appointments = obj.leadership_appointments.filter(
            is_active=True,
            starts_on__lte=today,
        ).filter(
            Q(ends_on__isnull=True) | Q(ends_on__gte=today)
        ).select_related(
            "user", "appointed_by", "campus"
        ).order_by("scope", "role", "campus__name")

        return YearGroupLeadershipAppointmentSerializer(
            appointments,
            many=True,
            context=self.context,
        ).data


class YearGroupManagementGrantSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_full_name = serializers.SerializerMethodField()

    granted_by_email = serializers.EmailField(
        source="granted_by.email", read_only=True
    )

    is_current = serializers.BooleanField(read_only=True)

    class Meta:
        model = YearGroupManagementGrant
        fields = (
            "id", "user", "user_email", "user_full_name",
            "granted_by", "granted_by_email",
            "starts_on", "ends_on", "is_active",
            "is_current", "notes", "created_at", "updated_at",
        )
        read_only_fields = (
            "granted_by", "is_active", "created_at", "updated_at",
        )

    def get_user_full_name(self, obj):
        return obj.user.get_full_name().strip() or obj.user.email

    def validate_user(self, user):
        if not user.is_active:
            raise serializers.ValidationError(
                "An inactive user cannot receive management authority."
            )
        return user

    def validate(self, attrs):
        instance = self.instance or YearGroupManagementGrant()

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

        grant = YearGroupManagementGrant(
            **validated_data,
            granted_by=request.user,
        )

        grant.full_clean()
        grant.save()

        return grant


# =============================================================
# DEPARTMENTS
# =============================================================

class DepartmentUnitSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(
        source="department.name", read_only=True
    )

    campus_details = CampusSummarySerializer(
        source="campus", read_only=True
    )

    class Meta:
        model = DepartmentUnit
        fields = (
            "id", "department", "department_name",
            "scope", "campus", "campus_details",
            "description", "is_active",
            "created_at", "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")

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
    units = DepartmentUnitSerializer(many=True, read_only=True)

    class Meta:
        model = Department
        fields = (
            "id", "name", "description", "display_order",
            "is_active", "units", "created_at", "updated_at",
        )
        read_only_fields = ("created_at", "updated_at")


# =============================================================
# DEPARTMENT LEADERSHIP APPOINTMENTS
# =============================================================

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

    reason = serializers.CharField(
        write_only=True,
        required=True,
        trim_whitespace=True,
    )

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
            "spiritual_year",
            "appointed_by",
            "appointed_by_email",
            "starts_on",
            "ends_on",
            "is_active",
            "is_current",
            "notes",
            "reason",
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
        request = self.context.get("request")

        reason = attrs.get("reason")

        if not reason or not reason.strip():
            raise serializers.ValidationError({
                "reason": "A reason is required for this appointment operation."
            })

        instance = self.instance or DepartmentLeadershipAppointment()

        for field, value in attrs.items():
            if field != "reason":
                setattr(instance, field, value)

        try:
            instance.full_clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                getattr(exc, "message_dict", exc.messages)
            )

        # Enforce appointment scope for Campus Clerks.
        if request and request.user.is_authenticated:
            user = request.user

            is_global_manager = (
                user.is_staff
                or user.is_superuser
                or is_overall_head_elder(user)
                or is_overall_church_clerk(user)
            )

            if not is_global_manager:
                unit = instance.department_unit

                if (
                    unit.scope != DepartmentUnit.Scope.CAMPUS
                    or not unit.campus_id
                ):
                    raise serializers.ValidationError({
                        "department_unit": (
                            "Campus Clerks cannot manage overall "
                            "department appointments."
                        )
                    })

                has_campus_authority = active_church_leadership(
                    user
                ).filter(
                    role=LeadershipAppointment.Role.CAMPUS_CLERK,
                    scope=LeadershipAppointment.Scope.CAMPUS,
                    campus_id=unit.campus_id,
                ).exists()

                if not has_campus_authority:
                    raise serializers.ValidationError({
                        "department_unit": (
                            "You can only manage appointments "
                            "within your appointed campus."
                        )
                    })

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        request = self.context["request"]
        reason = validated_data.pop("reason")

        appointment = DepartmentLeadershipAppointment(
            **validated_data,
            appointed_by=request.user,
        )

        appointment.full_clean()
        appointment.save()

        record_department_appointment_event(
            appointment=appointment,
            actor=request.user,
            action=DepartmentLeadershipAuditEvent.Action.APPOINTED,
            reason=reason,
            after_state=department_appointment_snapshot(appointment),
        )

        return appointment

    @transaction.atomic
    def update(self, instance, validated_data):
        request = self.context["request"]
        reason = validated_data.pop("reason")

        before_state = department_appointment_snapshot(instance)

        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.full_clean()
        instance.save()

        after_state = department_appointment_snapshot(instance)

        record_department_appointment_event(
            appointment=instance,
            actor=request.user,
            action=DepartmentLeadershipAuditEvent.Action.MODIFIED,
            reason=reason,
            before_state=before_state,
            after_state=after_state,
        )

        return instance