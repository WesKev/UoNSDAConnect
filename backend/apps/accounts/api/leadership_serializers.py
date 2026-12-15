from django.db import transaction

from rest_framework import serializers

from apps.accounts.leadership_models import LeadershipAppointment
from apps.accounts.audit_models import LeadershipAppointmentAuditEvent


class LeadershipAppointmentSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(
        source="user.email",
        read_only=True,
    )

    user_full_name = serializers.SerializerMethodField()

    appointed_by_email = serializers.EmailField(
        source="appointed_by.email",
        read_only=True,
    )

    is_current = serializers.BooleanField(read_only=True)

    reason = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=False,
    )

    class Meta:
        model = LeadershipAppointment

        fields = [
            "id",
            "user",
            "user_email",
            "user_full_name",
            "role",
            "scope",
            "campus",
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
        ]

        read_only_fields = [
            "id",
            "appointed_by",
            "created_at",
            "updated_at",
            "is_current",
        ]

    def get_user_full_name(self, obj):
        return obj.user.get_full_name()

    def validate_user(self, user):
        if not user.is_active:
            raise serializers.ValidationError(
                "You cannot appoint an inactive user."
            )

        return user

    def _snapshot(self, appointment):
        return {
            "user_id": appointment.user_id,
            "user_name": appointment.user.get_full_name(),
            "role": appointment.role,
            "role_display": appointment.get_role_display(),
            "scope": appointment.scope,
            "campus_id": appointment.campus_id,
            "campus_name": (
                appointment.campus.name
                if appointment.campus_id
                else None
            ),
            "starts_on": (
                appointment.starts_on.isoformat()
                if appointment.starts_on else None
            ),
            "ends_on": (
                appointment.ends_on.isoformat()
                if appointment.ends_on else None
            ),
            "is_active": appointment.is_active,
            "notes": appointment.notes,
        }

    def validate(self, attrs):
        instance = self.instance

        user = attrs.get(
            "user",
            instance.user if instance else None,
        )

        if user and self.context["request"].user.pk == user.pk:
            raise serializers.ValidationError(
                "You cannot appoint yourself."
            )

        appointment = instance or LeadershipAppointment()

        for field in (
            "user",
            "role",
            "scope",
            "campus",
            "starts_on",
            "ends_on",
            "is_active",
            "notes",
        ):
            if field in attrs:
                setattr(appointment, field, attrs[field])

        try:
            appointment.full_clean()
        except Exception as exc:
            if hasattr(exc, "message_dict"):
                raise serializers.ValidationError(exc.message_dict)

            raise serializers.ValidationError(str(exc))

        if instance and not attrs.get("reason", "").strip():
            raise serializers.ValidationError({
                "reason": (
                    "A reason is required when modifying an appointment."
                )
            })

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        validated_data.pop("reason", None)

        actor = self.context["request"].user

        appointment = LeadershipAppointment(
            **validated_data,
            appointed_by=actor,
        )

        appointment.full_clean()
        appointment.save()

        snapshot = self._snapshot(appointment)

        LeadershipAppointmentAuditEvent.objects.create(
            appointment=appointment,
            actor=actor,
            action=LeadershipAppointmentAuditEvent.Action.APPOINTED,
            reason=appointment.notes,
            before_state={},
            after_state=snapshot,
        )

        return appointment

    @transaction.atomic
    def update(self, instance, validated_data):
        actor = self.context["request"].user
        reason = validated_data.pop("reason", "").strip()

        before_state = self._snapshot(instance)

        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.full_clean()
        instance.save()

        after_state = self._snapshot(instance)

        LeadershipAppointmentAuditEvent.objects.create(
            appointment=instance,
            actor=actor,
            action=LeadershipAppointmentAuditEvent.Action.MODIFIED,
            reason=reason,
            before_state=before_state,
            after_state=after_state,
        )

        return instance