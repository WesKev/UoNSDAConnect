
from django.db.models import Q
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.models import (
    Notification,
    NotificationRecipient,
)
from .serializers import NotificationSerializer


def active_notification_filter(now):
    return Q(notification__expires_at__isnull=True) | Q(
        notification__expires_at__gt=now
    )


class NotificationListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        now = timezone.now()

        return Notification.objects.filter(
            recipient_records__user=self.request.user,
        ).filter(
            Q(expires_at__isnull=True) | Q(expires_at__gt=now)
        ).distinct().select_related(
            "sender",
        ).prefetch_related(
            "audiences",
            "audiences__campus",
        )


class NotificationDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        now = timezone.now()

        return Notification.objects.filter(
            recipient_records__user=self.request.user,
        ).filter(
            Q(expires_at__isnull=True) | Q(expires_at__gt=now)
        ).distinct().select_related(
            "sender",
        ).prefetch_related(
            "audiences",
            "audiences__campus",
        )


class MarkNotificationReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        try:
            recipient = NotificationRecipient.objects.select_related(
                "notification"
            ).get(
                notification_id=pk,
                user=request.user,
            )
        except NotificationRecipient.DoesNotExist:
            return Response(
                {"detail": "Notification not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if (
            recipient.notification.expires_at
            and recipient.notification.expires_at <= timezone.now()
        ):
            return Response(
                {"detail": "This notification has expired."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if recipient.read_at is None:
            recipient.read_at = timezone.now()
            recipient.save(update_fields=["read_at"])

        return Response(
            {
                "detail": "Notification marked as read.",
                "read_at": recipient.read_at,
            },
            status=status.HTTP_200_OK,
        )


class UnreadNotificationCountView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        now = timezone.now()

        count = NotificationRecipient.objects.filter(
            user=request.user,
            read_at__isnull=True,
        ).filter(
            active_notification_filter(now)
        ).count()

        return Response({"unread_count": count})
