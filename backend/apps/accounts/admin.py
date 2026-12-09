
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from apps.accounts.leadership_models import LeadershipAppointment

from .models import (
    User,
    MemberProfile,
    Affiliation,
    AffiliationApplication,
    YearGroupAssignment,
)


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ("email",)

    list_display = (
        "email",
        "first_name",
        "last_name",
        "phone",
        "is_staff",
        "is_active",
    )

    search_fields = ("email", "first_name", "last_name", "phone")
    list_filter = ("is_staff", "is_active", "is_superuser")

    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Personal information", {
            "fields": ("first_name", "last_name", "phone")
        }),
        ("Permissions", {
            "fields": (
                "is_active",
                "is_staff",
                "is_superuser",
                "groups",
                "user_permissions",
            )
        }),
        ("Important dates", {
            "fields": ("last_login", "date_joined")
        }),
    )

    add_fieldsets = (
        (None, {
            "classes": ("wide",),
            "fields": (
                "email",
                "phone",
                "first_name",
                "last_name",
                "password1",
                "password2",
            ),
        }),
    )

    filter_horizontal = ("groups", "user_permissions")


@admin.register(MemberProfile)
class MemberProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "gender_category", "created_at")
    list_filter = ("gender_category",)
    search_fields = ("user__first_name", "user__last_name", "user__email")
    autocomplete_fields = ("user",)


@admin.register(Affiliation)
class AffiliationAdmin(admin.ModelAdmin):
    list_display = (
        "profile",
        "affiliation_type",
        "campus",
        "is_active",
        "start_date",
        "end_date",
    )

    list_filter = ("affiliation_type", "is_active", "campus")

    search_fields = (
        "profile__user__first_name",
        "profile__user__last_name",
        "profile__user__email",
    )

    autocomplete_fields = ("profile", "campus")
    date_hierarchy = "start_date"


@admin.register(AffiliationApplication)
class AffiliationApplicationAdmin(admin.ModelAdmin):
    list_display = (
        "profile",
        "requested_affiliation",
        "status",
        "created_at",
        "reviewed_by",
    )

    list_filter = ("requested_affiliation", "status")

    search_fields = (
        "profile__user__first_name",
        "profile__user__last_name",
        "profile__user__email",
    )

    autocomplete_fields = (
        "profile",
        "church_campus",
        "study_campus",
        "requested_year_group",
        "previous_campus",
        "reviewed_by",
    )

    readonly_fields = ("created_at", "updated_at")


@admin.register(YearGroupAssignment)
class YearGroupAssignmentAdmin(admin.ModelAdmin):
    list_display = (
        "profile",
        "year_group",
        "assigned_by",
        "effective_from",
        "effective_until",
        "is_current",
    )

    list_filter = ("year_group", "is_current")

    search_fields = (
        "profile__user__first_name",
        "profile__user__last_name",
        "profile__user__email",
    )

    autocomplete_fields = ("profile", "year_group", "assigned_by")
    readonly_fields = ("assigned_at",)


@admin.register(LeadershipAppointment)
class LeadershipAppointmentAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "role",
        "scope",
        "campus",
        "starts_on",
        "ends_on",
        "is_active",
    )

    list_filter = (
        "role",
        "scope",
        "is_active",
        "campus",
    )

    search_fields = (
        "user__first_name",
        "user__last_name",
        "user__email",
    )

    autocomplete_fields = ("user", "appointed_by")

    readonly_fields = ("created_at", "updated_at")

    date_hierarchy = "starts_on"
