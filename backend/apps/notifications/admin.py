
from django.contrib import admin

from .models import (
    Notification,
    NotificationAudience,
    NotificationRecipient,
)


class NotificationAudienceInline(admin.TabularInline):
    model = NotificationAudience
    extra = 0


class NotificationRecipientInline(admin.TabularInline):
    model = NotificationRecipient
    extra = 0
    readonly_fields = ("user", "delivered_at", "read_at")
    can_delete = False


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "sender",
        "created_at",
        "expires_at",
    )
    search_fields = (
        "title",
        "message",
        "sender__email",
    )
    list_filter = ("created_at",)
    readonly_fields = ("created_at", "updated_at")
    inlines = [
        NotificationAudienceInline,
        NotificationRecipientInline,
    ]


@admin.register(NotificationAudience)
class NotificationAudienceAdmin(admin.ModelAdmin):
    list_display = (
        "notification",
        "audience_type",
        "campus",
        "affiliation_type",
        "gender_category",
    )
    list_filter = ("audience_type", "campus")


@admin.register(NotificationRecipient)
class NotificationRecipientAdmin(admin.ModelAdmin):
    list_display = (
        "notification",
        "user",
        "delivered_at",
        "read_at",
    )
    list_filter = ("delivered_at", "read_at")
    search_fields = (
        "user__email",
        "notification__title",
    )
    readonly_fields = (
        "notification",
        "user",
        "delivered_at",
        "read_at",
    )
