
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone


class Notification(models.Model):
    title = models.CharField(max_length=180)
    message = models.TextField()
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="notifications_sent",
    )
    expires_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def clean(self):
        if self.expires_at and self.expires_at <= timezone.now():
            raise ValidationError(
                {"expires_at": "Expiry must be in the future."}
            )

    def __str__(self):
        return self.title


class NotificationAudience(models.Model):
    class Type(models.TextChoices):
        EVERYONE = "EVERYONE", "Everyone"
        CAMPUS = "CAMPUS", "Campus"
        AFFILIATION = "AFFILIATION", "Affiliation"
        GENDER = "GENDER", "Sentinel or Pearl"
        CAMPUS_AFFILIATION = "CAMPUS_AFFILIATION", "Campus affiliation"
        CAMPUS_GENDER = "CAMPUS_GENDER", "Campus Sentinel or Pearl"
        LEADERSHIP_ROLE = "LEADERSHIP_ROLE", "Overall leadership role"
        CAMPUS_LEADERSHIP_ROLE = (
            "CAMPUS_LEADERSHIP_ROLE",
            "Campus leadership role",
        )

    notification = models.ForeignKey(
        Notification,
        on_delete=models.CASCADE,
        related_name="audiences",
    )
    audience_type = models.CharField(
        max_length=30,
        choices=Type.choices,
    )
    campus = models.ForeignKey(
        "church.Campus",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="notification_audiences",
    )
    affiliation_type = models.CharField(
        max_length=12,
        choices=[
            ("STUDENT", "Student"),
            ("ASSOCIATE", "Associate"),
            ("PATRON", "Patron"),
            ("MATRON", "Matron"),
            ("PASTOR", "Pastor"),
        ],
        blank=True,
    )
    gender_category = models.CharField(
        max_length=10,
        choices=[
            ("SENTINEL", "Sentinel"),
            ("PEARL", "Pearl"),
        ],
        blank=True,
    )
    leadership_role = models.CharField(
        max_length=40,
        blank=True,
    )

    class Meta:
        ordering = ["id"]

    def clean(self):
        errors = {}
        kind = self.audience_type

        campus_required = {
            self.Type.CAMPUS,
            self.Type.CAMPUS_AFFILIATION,
            self.Type.CAMPUS_GENDER,
            self.Type.CAMPUS_LEADERSHIP_ROLE,
        }
        affiliation_required = {
            self.Type.AFFILIATION,
            self.Type.CAMPUS_AFFILIATION,
        }
        gender_required = {
            self.Type.GENDER,
            self.Type.CAMPUS_GENDER,
        }
        role_required = {
            self.Type.LEADERSHIP_ROLE,
            self.Type.CAMPUS_LEADERSHIP_ROLE,
        }

        if kind in campus_required and not self.campus_id:
            errors["campus"] = "Select a campus for this audience."
        if kind not in campus_required and self.campus_id:
            errors["campus"] = "This audience must not specify a campus."

        if kind in affiliation_required and not self.affiliation_type:
            errors["affiliation_type"] = "Select an affiliation."
        if kind not in affiliation_required and self.affiliation_type:
            errors["affiliation_type"] = (
                "This audience must not specify an affiliation."
            )

        if kind in gender_required and not self.gender_category:
            errors["gender_category"] = "Select Sentinel or Pearl."
        if kind not in gender_required and self.gender_category:
            errors["gender_category"] = (
                "This audience must not specify a gender category."
            )

        if kind in role_required and not self.leadership_role:
            errors["leadership_role"] = "Select a leadership role."
        if kind not in role_required and self.leadership_role:
            errors["leadership_role"] = (
                "This audience must not specify a leadership role."
            )

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f"{self.notification.title}: {self.get_audience_type_display()}"


class NotificationRecipient(models.Model):
    notification = models.ForeignKey(
        Notification,
        on_delete=models.CASCADE,
        related_name="recipient_records",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notification_records",
    )
    delivered_at = models.DateTimeField(default=timezone.now)
    read_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ["-delivered_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["notification", "user"],
                name="unique_notification_recipient",
            ),
        ]
        indexes = [
            models.Index(fields=["user", "read_at"]),
            models.Index(fields=["notification", "delivered_at"]),
        ]

    @property
    def is_read(self):
        return self.read_at is not None

    def __str__(self):
        return f"{self.user} — {self.notification.title}"
