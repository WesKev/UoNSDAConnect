from django.conf import settings
from django.db import models


class ImmutableAuditModel(models.Model):
    """
    Base class for append-only audit records.

    Existing audit records cannot be edited or deleted through
    normal model operations.
    """

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValueError("Audit records cannot be modified.")

        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("Audit records cannot be deleted.")


class AffiliationApplicationAuditEvent(ImmutableAuditModel):

    class Action(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Submitted"
        UNDER_REVIEW = "UNDER_REVIEW", "Marked under review"
        APPROVED = "APPROVED", "Approved"
        DECLINED = "DECLINED", "Declined"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"
        REOPENED = "REOPENED", "Reopened"
        DECISION_REVERSED = "DECISION_REVERSED", "Decision reversed"
        MEMBERSHIP_REVOKED = "MEMBERSHIP_REVOKED", "Membership revoked"
        REPAIRED = "REPAIRED", "Membership records repaired"

    application = models.ForeignKey(
        "accounts.AffiliationApplication",
        on_delete=models.PROTECT,
        related_name="audit_events",
    )

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="affiliation_audit_events",
    )

    action = models.CharField(
        max_length=30,
        choices=Action.choices,
    )

    previous_status = models.CharField(
        max_length=15,
        blank=True,
    )

    new_status = models.CharField(
        max_length=15,
        blank=True,
    )

    reason = models.TextField(blank=True)

    details = models.JSONField(default=dict, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(
                fields=["application", "-created_at"],
                name="aff_audit_app_date_idx",
            ),
            models.Index(
                fields=["actor", "-created_at"],
                name="aff_audit_actor_date_idx",
            ),
            models.Index(
                fields=["action", "-created_at"],
                name="aff_audit_action_date_idx",
            ),
        ]

    def __str__(self):
        return (
            f"{self.get_action_display()} — "
            f"Application #{self.application_id}"
        )


class LeadershipAppointmentAuditEvent(ImmutableAuditModel):

    class Action(models.TextChoices):
        APPOINTED = "APPOINTED", "Appointed"
        MODIFIED = "MODIFIED", "Appointment modified"
        ENDED = "ENDED", "Appointment ended"
        REINSTATED = "REINSTATED", "Appointment reinstated"
        REVERSED = "REVERSED", "Appointment reversed"

    appointment = models.ForeignKey(
        "accounts.LeadershipAppointment",
        on_delete=models.PROTECT,
        related_name="audit_events",
    )

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="leadership_audit_events",
    )

    action = models.CharField(
        max_length=20,
        choices=Action.choices,
    )

    reason = models.TextField(blank=True)

    before_state = models.JSONField(
        default=dict,
        blank=True,
    )

    after_state = models.JSONField(
        default=dict,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(
                fields=["appointment", "-created_at"],
                name="lead_audit_appt_date_idx",
            ),
            models.Index(
                fields=["actor", "-created_at"],
                name="lead_audit_actor_date_idx",
            ),
            models.Index(
                fields=["action", "-created_at"],
                name="lead_audit_action_date_idx",
            ),
        ]

    def __str__(self):
        return (
            f"{self.get_action_display()} — "
            f"Appointment #{self.appointment_id}"
        )