from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone


class LeadershipAppointment(models.Model):
    class Role(models.TextChoices):
        # Overall church leadership
        OVERALL_HEAD_ELDER = "OVERALL_HEAD_ELDER", "Overall Head Elder"
        OVERALL_HEAD_ELDER_LIAISON = (
            "OVERALL_HEAD_ELDER_LIAISON",
            "Overall Head Elder Liaison",
        )
        OVERALL_HEAD_ELDER_ADMINISTRATION = (
            "OVERALL_HEAD_ELDER_ADMINISTRATION",
            "Overall Head Elder Administration",
        )
        OVERALL_CHURCH_CLERK = "OVERALL_CHURCH_CLERK", "Overall Church Clerk"
        OVERALL_ASSOCIATE_HEAD = "OVERALL_ASSOCIATE_HEAD", "Overall Associate Head"

        # Campus leadership
        CAMPUS_ELDER = "CAMPUS_ELDER", "Campus Elder"
        CAMPUS_CLERK = "CAMPUS_CLERK", "Campus Church Clerk"
        CAMPUS_HEAD_ELDER = "CAMPUS_HEAD_ELDER", "Campus Head Elder"
        CAMPUS_HEAD_ELDER_ASSISTANT = (
            "CAMPUS_HEAD_ELDER_ASSISTANT",
            "Assistant Campus Head Elder",
        )
        CAMPUS_ASSOCIATE_HEAD = "CAMPUS_ASSOCIATE_HEAD", "Campus Associate Head"

        # Overall finance leadership
        OVERALL_TREASURER = "OVERALL_TREASURER", "Overall Treasurer"
        OVERALL_ASSISTANT_TREASURER = (
            "OVERALL_ASSISTANT_TREASURER",
            "Assistant Overall Treasurer",
        )
        OVERALL_FINANCE_ELDER = (
            "OVERALL_FINANCE_ELDER",
            "Overall Finance Elder",
        )
        OVERALL_FINANCE_VIEWER = (
            "OVERALL_FINANCE_VIEWER",
            "Overall Finance Viewer",
        )

        # Campus finance leadership
        CAMPUS_TREASURER = "CAMPUS_TREASURER", "Campus Treasurer"
        CAMPUS_ASSISTANT_TREASURER = (
            "CAMPUS_ASSISTANT_TREASURER",
            "Assistant Campus Treasurer",
        )
        CAMPUS_FINANCE_ELDER = (
            "CAMPUS_FINANCE_ELDER",
            "Campus Finance Elder",
        )

    class Scope(models.TextChoices):
        OVERALL = "OVERALL", "Overall"
        CAMPUS = "CAMPUS", "Campus"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="leadership_appointments",
    )
    role = models.CharField(max_length=50, choices=Role.choices)
    scope = models.CharField(max_length=10, choices=Scope.choices)
    campus = models.ForeignKey(
        "church.Campus",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="leadership_appointments",
    )
    appointed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="appointed_leadership",
    )
    starts_on = models.DateField(default=timezone.localdate)
    ends_on = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("scope", "campus__name", "role", "user__last_name")
        indexes = [
            models.Index(fields=("user", "role", "is_active")),
            models.Index(fields=("scope", "campus", "role", "is_active")),
        ]

    def clean(self):
        super().clean()

        overall_roles = {
            self.Role.OVERALL_HEAD_ELDER,
            self.Role.OVERALL_HEAD_ELDER_LIAISON,
            self.Role.OVERALL_HEAD_ELDER_ADMINISTRATION,
            self.Role.OVERALL_CHURCH_CLERK,
            self.Role.OVERALL_ASSOCIATE_HEAD,
            self.Role.OVERALL_TREASURER,
            self.Role.OVERALL_ASSISTANT_TREASURER,
            self.Role.OVERALL_FINANCE_ELDER,
            self.Role.OVERALL_FINANCE_VIEWER,
        }

        campus_roles = {
            self.Role.CAMPUS_ELDER,
            self.Role.CAMPUS_CLERK,
            self.Role.CAMPUS_HEAD_ELDER,
            self.Role.CAMPUS_HEAD_ELDER_ASSISTANT,
            self.Role.CAMPUS_ASSOCIATE_HEAD,
            self.Role.CAMPUS_TREASURER,
            self.Role.CAMPUS_ASSISTANT_TREASURER,
            self.Role.CAMPUS_FINANCE_ELDER,
        }

        if self.role in overall_roles:
            if self.scope != self.Scope.OVERALL or self.campus_id:
                raise ValidationError(
                    "Overall leadership appointments must have Overall "
                    "scope and no campus."
                )

        elif self.role in campus_roles:
            if self.scope != self.Scope.CAMPUS or not self.campus_id:
                raise ValidationError(
                    "Campus leadership appointments must belong to a campus."
                )

        if self.ends_on and self.ends_on < self.starts_on:
            raise ValidationError("The end date cannot be before the start date.")

    @property
    def is_current(self):
        today = timezone.localdate()
        return (
            self.is_active
            and self.starts_on <= today
            and (self.ends_on is None or self.ends_on >= today)
        )

    def __str__(self):
        if self.scope == self.Scope.CAMPUS and self.campus_id:
            return f"{self.get_role_display()} — {self.campus.name}"
        return self.get_role_display()