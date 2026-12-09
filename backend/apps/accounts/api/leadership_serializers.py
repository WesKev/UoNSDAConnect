
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.leadership_models import LeadershipAppointment
from apps.accounts.models import User


class LeadershipAppointmentSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_full_name = serializers.SerializerMethodField()
    appointed_by_email = serializers.EmailField(
        source="appointed_by.email",
        read_only=True,
    )
    is_current = serializers.BooleanField(read_only=True)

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

        return attrs

    def create(self, validated_data):
        appointment = LeadershipAppointment(
            **validated_data,
            appointed_by=self.context["request"].user,
        )
        appointment.full_clean()
        appointment.save()
        return appointment

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.full_clean()
        instance.save()
        return instance
