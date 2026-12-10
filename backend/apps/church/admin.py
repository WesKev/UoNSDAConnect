
from django.contrib import admin

from .models import (
    Campus,
    YearGroup,
    YearGroupManagementGrant,
    YearGroupLeadershipAppointment,
    Department,
    DepartmentUnit,
    DepartmentLeadershipAppointment,
)


@admin.register(Campus)
class CampusAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "display_order", "is_active")
    list_editable = ("display_order", "is_active")
    search_fields = ("name", "code")
    list_filter = ("is_active",)


@admin.register(YearGroup)
class YearGroupAdmin(admin.ModelAdmin):
    list_display = ("name", "display_order", "is_active")
    list_editable = ("display_order", "is_active")
    search_fields = ("name", "description")
    list_filter = ("is_active",)
    readonly_fields = ("created_at", "updated_at")


@admin.register(YearGroupManagementGrant)
class YearGroupManagementGrantAdmin(admin.ModelAdmin):
    list_display = ("user", "granted_by", "starts_on", "ends_on", "is_active")
    list_filter = ("is_active",)
    search_fields = ("user__email", "user__first_name", "user__last_name")
    autocomplete_fields = ("user", "granted_by")
    readonly_fields = ("created_at", "updated_at")


@admin.register(YearGroupLeadershipAppointment)
class YearGroupLeadershipAppointmentAdmin(admin.ModelAdmin):
    list_display = (
        "year_group", "user", "role", "scope", "campus",
        "starts_on", "ends_on", "is_active",
    )
    list_filter = ("role", "scope", "campus", "is_active")
    search_fields = (
        "year_group__name", "user__email",
        "user__first_name", "user__last_name",
    )
    autocomplete_fields = ("year_group", "user", "campus", "appointed_by")
    readonly_fields = ("created_at", "updated_at")
    date_hierarchy = "starts_on"


class DepartmentUnitInline(admin.TabularInline):
    model = DepartmentUnit
    extra = 0
    fields = ("scope", "campus", "is_active")


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ("name", "display_order", "is_active", "created_at")
    list_editable = ("display_order", "is_active")
    search_fields = ("name", "description")
    list_filter = ("is_active",)
    inlines = (DepartmentUnitInline,)
    readonly_fields = ("created_at", "updated_at")


@admin.register(DepartmentUnit)
class DepartmentUnitAdmin(admin.ModelAdmin):
    list_display = ("department", "scope", "campus", "is_active", "created_at")
    list_filter = ("scope", "campus", "is_active")
    search_fields = ("department__name", "campus__name")
    autocomplete_fields = ("department", "campus")
    readonly_fields = ("created_at", "updated_at")


@admin.register(DepartmentLeadershipAppointment)
class DepartmentLeadershipAppointmentAdmin(admin.ModelAdmin):
    list_display = (
        "user", "department_unit", "role",
        "starts_on", "ends_on", "is_active",
    )
    list_filter = (
        "role", "is_active",
        "department_unit__scope", "department_unit__campus",
    )
    search_fields = (
        "user__email", "user__first_name",
        "user__last_name", "department_unit__department__name",
    )
    autocomplete_fields = ("department_unit", "user", "appointed_by")
    readonly_fields = ("created_at", "updated_at")
    date_hierarchy = "starts_on"
