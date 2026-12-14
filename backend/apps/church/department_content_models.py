from django.conf import settings
from django.db import models

from .models import Department, DepartmentUnit


class DepartmentProgramme(models.Model):
    department_unit = models.ForeignKey(
        DepartmentUnit,
        on_delete=models.CASCADE,
        related_name="programmes",
    )
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    date = models.DateField()
    venue = models.CharField(max_length=180, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="department_programmes_created",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="department_programmes_updated",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["date", "created_at"]
        indexes = [
            models.Index(
                fields=["department_unit", "date"],
                name="dept_prog_unit_date_idx",
            ),
        ]

    def __str__(self):
        return f"{self.title} — {self.department_unit}"


class DepartmentAnnouncement(models.Model):
    department_unit = models.ForeignKey(
        DepartmentUnit,
        on_delete=models.CASCADE,
        related_name="announcements",
    )
    title = models.CharField(max_length=180)
    message = models.TextField()

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="department_announcements_created",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="department_announcements_updated",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["department_unit", "-created_at"],
                name="dept_announce_unit_date_idx",
            ),
        ]

    def __str__(self):
        return f"{self.title} — {self.department_unit}"


class DepartmentSuggestion(models.Model):
    class Type(models.TextChoices):
        SUGGESTION = "SUGGESTION", "Suggestion"
        RECOMMENDATION = "RECOMMENDATION", "Recommendation"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        RESPONDED = "RESPONDED", "Responded"

    department = models.ForeignKey(
        Department,
        on_delete=models.CASCADE,
        related_name="suggestions",
    )
    type = models.CharField(max_length=20, choices=Type.choices)
    subject = models.CharField(max_length=180)
    message = models.TextField()

    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="department_suggestions_submitted",
    )
    submitted_at = models.DateTimeField(auto_now_add=True)

    status = models.CharField(
        max_length=12,
        choices=Status.choices,
        default=Status.PENDING,
    )
    response = models.TextField(blank=True)
    responded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="department_suggestions_responded",
    )
    responded_at = models.DateTimeField(null=True, blank=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-submitted_at"]
        indexes = [
            models.Index(
                fields=["department", "-submitted_at"],
                name="dept_suggest_dept_date_idx",
            ),
            models.Index(
                fields=["department", "status"],
                name="dept_suggest_dept_status_idx",
            ),
        ]

    def __str__(self):
        return f"{self.subject} — {self.department.name}"


class DepartmentChatMessage(models.Model):
    department_unit = models.ForeignKey(
        DepartmentUnit,
        on_delete=models.CASCADE,
        related_name="chat_messages",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="department_chat_messages",
    )
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(
                fields=["department_unit", "created_at"],
                name="dept_chat_unit_date_idx",
            ),
        ]

    def __str__(self):
        return f"{self.author} — {self.department_unit}"