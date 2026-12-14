from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.core.exceptions import ValidationError

from apps.accounts.leadership_models import LeadershipAppointment

from apps.accounts.services import (
    approve_affiliation_application,
    decline_affiliation_application,
    mark_affiliation_application_under_review,
    repair_approved_affiliation_application,
)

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

    readonly_fields = (
        "status",
        "reviewed_by",
        "reviewed_at",
        "created_at",
        "updated_at",
    )

    actions = (
        "mark_selected_under_review",
        "approve_selected_applications",
        "decline_selected_applications",
        "repair_approved_applications",
    )

    @admin.action(description="Move selected applications under review")
    def mark_selected_under_review(self, request, queryset):

        updated = 0
        errors = []

        for application in queryset:
            try:
                mark_affiliation_application_under_review(
                    application=application,
                    reviewer=request.user,
                )
                updated += 1

            except ValidationError as exc:
                errors.append(
                    f"Application #{application.pk}: {exc}"
                )

        if updated:
            self.message_user(
                request,
                f"Moved {updated} application(s) under review.",
                messages.SUCCESS,
            )

        for error in errors:
            self.message_user(request, error, messages.ERROR)

    @admin.action(description="Approve selected applications")
    def approve_selected_applications(self, request, queryset):

        approved = 0
        errors = []

        for application in queryset:
            try:
                approve_affiliation_application(
                    application=application,
                    reviewer=request.user,
                    decision_note=application.decision_note,
                )

                approved += 1

            except ValidationError as exc:
                errors.append(
                    f"Application #{application.pk}: {exc}"
                )

        if approved:
            self.message_user(
                request,
                f"Successfully approved {approved} application(s).",
                messages.SUCCESS,
            )

        for error in errors:
            self.message_user(request, error, messages.ERROR)

    @admin.action(description="Decline selected applications")
    def decline_selected_applications(self, request, queryset):

        declined = 0
        errors = []

        for application in queryset:
            try:
                decline_affiliation_application(
                    application=application,
                    reviewer=request.user,
                    decision_note=application.decision_note,
                )

                declined += 1

            except ValidationError as exc:
                errors.append(
                    f"Application #{application.pk}: {exc}"
                )

        if declined:
            self.message_user(
                request,
                f"Declined {declined} application(s).",
                messages.SUCCESS,
            )

        for error in errors:
            self.message_user(request, error, messages.ERROR)

    @admin.action(description="Repair records for approved applications")
    def repair_approved_applications(self, request, queryset):

        repaired = 0
        errors = []

        for application in queryset:
            try:
                affiliation_created, assignment_created = (
                    repair_approved_affiliation_application(
                        application=application,
                        reviewer=request.user,
                    )
                )

                if affiliation_created or assignment_created:
                    repaired += 1

            except ValidationError as exc:
                errors.append(
                    f"Application #{application.pk}: {exc}"
                )

        if repaired:
            self.message_user(
                request,
                f"Repaired membership records for {repaired} application(s).",
                messages.SUCCESS,
            )

        if not repaired and not errors:
            self.message_user(
                request,
                "No missing membership records were found.",
                messages.INFO,
            )

        for error in errors:
            self.message_user(request, error, messages.ERROR)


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