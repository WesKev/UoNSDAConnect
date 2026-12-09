
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from rest_framework import serializers

from apps.accounts.models import MemberProfile
from apps.accounts.leadership_models import LeadershipAppointment
from apps.notifications.models import (
    Notification,
    NotificationAudience,
    NotificationRecipient,
)
from .permissions import can_publish_to_audiences


class NotificationAudienceSerializer(serializers.ModelSerializer):
    campus_name = serializers.CharField(
        source="campus.name",
        read_only=True,
    )

    class Meta:
        model = NotificationAudience
        fields = [
            "id",
            "audience_type",
            "campus",
            "campus_name",
            "affiliation_type",
            "gender_category",
            "leadership_role",
        ]
        read_only_fields = ["id", "campus_name"]

    def validate(self, attrs):
        instance = NotificationAudience(**attrs)
        instance.clean()
        return attrs



def resolve_audience_users(audience):
    from apps.accounts.models import Affiliation

    kind = audience.audience_type

    active_affiliations = Affiliation.objects.filter(
        is_active=True,
        profile__user__is_active=True,
    )

    if kind == NotificationAudience.Type.EVERYONE:
        users = active_affiliations.values_list(
            "profile__user_id", flat=True
        )

    elif kind == NotificationAudience.Type.CAMPUS:
        users = active_affiliations.filter(
            campus=audience.campus,
        ).values_list("profile__user_id", flat=True)

    elif kind == NotificationAudience.Type.AFFILIATION:
        users = active_affiliations.filter(
            affiliation_type=audience.affiliation_type,
        ).values_list("profile__user_id", flat=True)

    elif kind == NotificationAudience.Type.GENDER:
        users = active_affiliations.filter(
            profile__gender_category=audience.gender_category,
        ).values_list("profile__user_id", flat=True)

    elif kind == NotificationAudience.Type.CAMPUS_AFFILIATION:
        users = active_affiliations.filter(
            campus=audience.campus,
            affiliation_type=audience.affiliation_type,
        ).values_list("profile__user_id", flat=True)

    elif kind == NotificationAudience.Type.CAMPUS_GENDER:
        users = active_affiliations.filter(
            campus=audience.campus,
            profile__gender_category=audience.gender_category,
        ).values_list("profile__user_id", flat=True)

    elif kind == NotificationAudience.Type.LEADERSHIP_ROLE:
        today = timezone.localdate()
        users = LeadershipAppointment.objects.filter(
            role=audience.leadership_role,
            scope=LeadershipAppointment.Scope.OVERALL,
            campus__isnull=True,
            is_active=True,
            user__is_active=True,
            starts_on__lte=today,
        ).filter(
            Q(ends_on__isnull=True) | Q(ends_on__gte=today)
        ).values_list("user_id", flat=True)

    elif kind == NotificationAudience.Type.CAMPUS_LEADERSHIP_ROLE:
        today = timezone.localdate()
        users = LeadershipAppointment.objects.filter(
            role=audience.leadership_role,
            scope=LeadershipAppointment.Scope.CAMPUS,
            campus=audience.campus,
            is_active=True,
            user__is_active=True,
            starts_on__lte=today,
        ).filter(
            Q(ends_on__isnull=True) | Q(ends_on__gte=today)
        ).values_list("user_id", flat=True)

    else:
        return set()

    return set(users.distinct())


class NotificationSerializer(serializers.ModelSerializer):
    audiences = NotificationAudienceSerializer(many=True)
    sender_name = serializers.CharField(
        source="sender.get_full_name",
        read_only=True,
    )
    recipient_count = serializers.SerializerMethodField()
    read_count = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = [
            "id",
            "title",
            "message",
            "sender",
            "sender_name",
            "audiences",
            "expires_at",
            "created_at",
            "recipient_count",
            "read_count",
        ]
        read_only_fields = [
            "id",
            "sender",
            "sender_name",
            "created_at",
            "recipient_count",
            "read_count",
        ]

    def validate_audiences(self, value):
        if not value:
            raise serializers.ValidationError(
                "Select at least one notification audience."
            )

        if any(
            item["audience_type"] == NotificationAudience.Type.EVERYONE
            for item in value
        ) and len(value) > 1:
            raise serializers.ValidationError(
                "Everyone must be the only selected audience."
            )

        return value

    def get_recipient_count(self, obj):
        return obj.recipient_records.count()

    def get_read_count(self, obj):
        return obj.recipient_records.filter(
            read_at__isnull=False
        ).count()

    @transaction.atomic
    def create(self, validated_data):
        audience_data = validated_data.pop("audiences")
        user = self.context["request"].user

        can_publish_to_audiences(user, audience_data)

        notification = Notification.objects.create(
            sender=user,
            **validated_data,
        )

        audiences = []
        for data in audience_data:
            audience = NotificationAudience(
                notification=notification,
                **data,
            )
            audience.full_clean()
            audience.save()
            audiences.append(audience)

        recipient_ids = set()
        for audience in audiences:
            recipient_ids.update(resolve_audience_users(audience))

        recipient_ids.discard(user.pk)

        NotificationRecipient.objects.bulk_create(
            [
                NotificationRecipient(
                    notification=notification,
                    user_id=user_id,
                )
                for user_id in recipient_ids
            ],
            ignore_conflicts=True,
        )

        return notification


class NotificationRecipientSerializer(serializers.ModelSerializer):
    notification = NotificationSerializer(read_only=True)
    is_read = serializers.BooleanField(read_only=True)

    class Meta:
        model = NotificationRecipient
        fields = [
            "id",
            "notification",
            "delivered_at",
            "read_at",
            "is_read",
        ]
