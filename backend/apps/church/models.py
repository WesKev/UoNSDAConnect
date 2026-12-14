
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.utils import timezone


class Campus(models.Model):
    name = models.CharField(max_length=150, unique=True)
    study_campus_name = models.CharField(max_length=150, default="")
    code = models.CharField(max_length=30, unique=True)
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name = "Campus"
        verbose_name_plural = "Campuses"

    def __str__(self):
        return self.name


class YearGroup(models.Model):
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True)
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name = "Year Group"
        verbose_name_plural = "Year Groups"

    def __str__(self):
        return self.name


class YearGroupManagementGrant(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="year_group_management_grants",
    )
    granted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="year_group_grants_made",
    )
    starts_on = models.DateField(default=timezone.localdate)
    ends_on = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["user__last_name", "user__first_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(is_active=True),
                name="unique_active_year_group_manager",
            ),
        ]

    def clean(self):
        super().clean()

        if self.ends_on and self.ends_on < self.starts_on:
            raise ValidationError({
                "ends_on": "The end date cannot be before the start date."
            })

        if self.user_id and not self.user.is_active:
            raise ValidationError({
                "user": "An inactive user cannot receive this permission."
            })

    @property
    def is_current(self):
        today = timezone.localdate()
        return (
            self.is_active
            and self.starts_on <= today
            and (self.ends_on is None or self.ends_on >= today)
        )

    def __str__(self):
        return f"Year Group Manager: {self.user}"


class YearGroupLeadershipAppointment(models.Model):
    class Role(models.TextChoices):
        SENTINEL_HEAD = "SENTINEL_HEAD", "Sentinel Head"
        PEARL_HEAD = "PEARL_HEAD", "Pearl Head"

    class Scope(models.TextChoices):
        OVERALL = "OVERALL", "Overall"
        CAMPUS = "CAMPUS", "Campus"

    year_group = models.ForeignKey(
        YearGroup,
        on_delete=models.PROTECT,
        related_name="leadership_appointments",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="year_group_leadership_appointments",
    )
    role = models.CharField(max_length=30, choices=Role.choices)
    scope = models.CharField(max_length=10, choices=Scope.choices)
    campus = models.ForeignKey(
        Campus,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="year_group_leadership_appointments",
    )
    appointed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="year_group_appointments_made",
    )
    starts_on = models.DateField(default=timezone.localdate)
    ends_on = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["year_group", "scope", "campus__name", "role"]
        constraints = [
            models.UniqueConstraint(
                fields=["year_group", "role"],
                condition=Q(is_active=True, scope="OVERALL"),
                name="unique_active_overall_year_group_head",
            ),
            models.UniqueConstraint(
                fields=["year_group", "campus", "role"],
                condition=Q(is_active=True, scope="CAMPUS"),
                name="unique_active_campus_year_group_head",
            ),
        ]

    def clean(self):
        super().clean()

        if self.scope == self.Scope.OVERALL and self.campus_id:
            raise ValidationError({
                "campus": "An overall appointment cannot have a campus."
            })

        if self.scope == self.Scope.CAMPUS and not self.campus_id:
            raise ValidationError({
                "campus": "A campus appointment must specify a campus."
            })

        if self.ends_on and self.ends_on < self.starts_on:
            raise ValidationError({
                "ends_on": "The end date cannot be before the start date."
            })

        if self.user_id and not self.user.is_active:
            raise ValidationError({
                "user": "An inactive user cannot hold an appointment."
            })

    @property
    def is_current(self):
        today = timezone.localdate()
        return (
            self.is_active
            and self.starts_on <= today
            and (self.ends_on is None or self.ends_on >= today)
        )

    def __str__(self):
        return f"{self.user} - {self.get_role_display()} ({self.year_group})"


class Department(models.Model):
    name = models.CharField(max_length=150, unique=True)
    description = models.TextField(blank=True)
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name = "Department"
        verbose_name_plural = "Departments"

    def __str__(self):
        return self.name


class DepartmentUnit(models.Model):
    class Scope(models.TextChoices):
        OVERALL = "OVERALL", "Overall"
        CAMPUS = "CAMPUS", "Campus"

    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name="units",
    )
    scope = models.CharField(max_length=10, choices=Scope.choices)
    campus = models.ForeignKey(
        Campus,
        on_delete=models.PROTECT,
        related_name="department_units",
        null=True,
        blank=True,
    )
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["department__display_order", "department__name"]
        verbose_name = "Department Unit"
        verbose_name_plural = "Department Units"
        constraints = [
            models.UniqueConstraint(
                fields=["department"],
                condition=Q(scope="OVERALL"),
                name="unique_overall_department_unit",
            ),
            models.UniqueConstraint(
                fields=["department", "campus"],
                condition=Q(scope="CAMPUS"),
                name="unique_campus_department_unit",
            ),
        ]

    def clean(self):
        super().clean()

        if self.scope == self.Scope.OVERALL and self.campus_id:
            raise ValidationError({
                "campus": "An overall department unit cannot belong to a campus."
            })

        if self.scope == self.Scope.CAMPUS and not self.campus_id:
            raise ValidationError({
                "campus": "A campus department unit must belong to a campus."
            })

    def __str__(self):
        if self.scope == self.Scope.OVERALL:
            return f"{self.department.name} - Overall"
        return f"{self.department.name} - {self.campus.name}"


class DepartmentLeadershipAppointment(models.Model):
    class Role(models.TextChoices):
        HEAD = "HEAD", "Department Head"
        ASSISTANT = "ASSISTANT", "Assistant Department Head"
        ELDER_IN_CHARGE = "ELDER_IN_CHARGE", "Elder in Charge"

    department_unit = models.ForeignKey(
        DepartmentUnit,
        on_delete=models.PROTECT,
        related_name="leadership_appointments",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="department_leadership_appointments",
    )
    role = models.CharField(max_length=30, choices=Role.choices)
    appointed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="department_appointments_made",
        null=True,
        blank=True,
    )
    starts_on = models.DateField()
    ends_on = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["department_unit", "role", "-starts_on"]
        verbose_name = "Department Leadership Appointment"
        verbose_name_plural = "Department Leadership Appointments"
        constraints = [
            models.UniqueConstraint(
                fields=["department_unit"],
                condition=Q(is_active=True, role="HEAD"),
                name="unique_active_department_head",
            ),
            models.UniqueConstraint(
                fields=["department_unit"],
                condition=Q(is_active=True, role="ELDER_IN_CHARGE"),
                name="unique_active_department_elder",
            ),
            models.UniqueConstraint(
                fields=["department_unit", "user", "role"],
                condition=Q(is_active=True),
                name="unique_active_department_user_role",
            ),
        ]

    def clean(self):
        super().clean()

        if self.ends_on and self.ends_on < self.starts_on:
            raise ValidationError({
                "ends_on": (
                    "The end date cannot be earlier than the appointment "
                    "start date."
                )
            })

        if self.user_id and not self.user.is_active:
            raise ValidationError({
                "user": (
                    "An inactive user cannot hold a department leadership "
                    "appointment."
                )
            })

    @property
    def is_current(self):
        today = timezone.localdate()
        return (
            self.is_active
            and self.starts_on <= today
            and (self.ends_on is None or self.ends_on >= today)
        )

    def __str__(self):
        return (
            f"{self.user} - {self.get_role_display()} "
            f"({self.department_unit})"
        )

# Department workspace content models
from .department_content_models import (
    DepartmentProgramme,
    DepartmentAnnouncement,
    DepartmentSuggestion,
    DepartmentChatMessage,
)
