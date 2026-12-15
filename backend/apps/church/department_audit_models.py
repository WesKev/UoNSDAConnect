from django.conf import settings
from django.db import models


class ImmutableDepartmentAuditQuerySet(models.QuerySet):
    def update(self, **kwargs):
        raise TypeError("Department audit events cannot be updated.")

    def delete(self):
        raise TypeError("Department audit events cannot be deleted.")


class DepartmentLeadershipAuditEvent(models.Model):
    class Action(models.TextChoices):
        APPOINTED = "APPOINTED", "Appointment recorded"
        MODIFIED = "MODIFIED", "Appointment modified"
        ENDED = "ENDED", "Appointment ended"
        REINSTATED = "REINSTATED", "Appointment reinstated"
        REVERSED = "REVERSED", "Appointment reversed"

    appointment = models.ForeignKey(
        "church.DepartmentLeadershipAppointment",
        on_delete=models.PROTECT,
        related_name="audit_events",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="department_appointment_audit_actions",
    )
    action = models.CharField(
        max_length=20,
        choices=Action.choices,
    )
    spiritual_year = models.PositiveSmallIntegerField()
    reason = models.TextField()
    before_state = models.JSONField(default=dict, blank=True)
    after_state = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    objects = ImmutableDepartmentAuditQuerySet.as_manager()

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["appointment", "-created_at"],
                name="dept_audit_appoint_date_idx",
            ),
            models.Index(
                fields=["actor", "-created_at"],
                name="dept_audit_actor_date_idx",
            ),
            models.Index(
                fields=["action", "-created_at"],
                name="dept_audit_action_date_idx",
            ),
            models.Index(
                fields=["spiritual_year", "-created_at"],
                name="dept_audit_year_date_idx",
            ),
        ]

    def save(self, *args, **kwargs):
        if self.pk:
            raise TypeError("Department audit events are immutable.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise TypeError("Department audit events cannot be deleted.")

    def __str__(self):
        return (
            f"{self.get_action_display()} — "
            f"{self.appointment} — {self.created_at}"
        )