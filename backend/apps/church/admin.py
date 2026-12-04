from django.contrib import admin

from .models import Campus, YearGroup


@admin.register(Campus)
class CampusAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "code",
        "display_order",
        "is_active",
    )

    list_editable = (
        "display_order",
        "is_active",
    )

    search_fields = (
        "name",
        "code",
    )

    list_filter = (
        "is_active",
    )


@admin.register(YearGroup)
class YearGroupAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "display_order",
        "is_active",
    )

    list_editable = (
        "display_order",
        "is_active",
    )

    search_fields = (
        "name",
    )

    list_filter = (
        "is_active",
    )