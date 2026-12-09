import uuid
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Sum
from django.utils import timezone


class FinancialAccount(models.Model):
    class Scope(models.TextChoices):
        OVERALL = "OVERALL", "Overall"
        CAMPUS = "CAMPUS", "Campus"
        DEPARTMENT = "DEPARTMENT", "Department"

    code = models.CharField(max_length=30, unique=True)
    name = models.CharField(max_length=150)
    scope = models.CharField(max_length=15, choices=Scope.choices)

    campus = models.ForeignKey(
        "church.Campus",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="financial_accounts",
    )
    department_unit = models.ForeignKey(
        "church.DepartmentUnit",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="financial_accounts",
    )

    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("scope", "name")
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(
                        scope="OVERALL",
                        campus__isnull=True,
                        department_unit__isnull=True,
                    )
                    | models.Q(
                        scope="CAMPUS",
                        campus__isnull=False,
                        department_unit__isnull=True,
                    )
                    | models.Q(
                        scope="DEPARTMENT",
                        department_unit__isnull=False,
                    )
                ),
                name="finance_account_scope_valid",
            ),
        ]

    def clean(self):
        super().clean()

        if self.scope == self.Scope.OVERALL:
            if self.campus_id or self.department_unit_id:
                raise ValidationError(
                    "Overall accounts cannot be assigned to a campus "
                    "or department."
                )

        elif self.scope == self.Scope.CAMPUS:
            if not self.campus_id or self.department_unit_id:
                raise ValidationError(
                    "Campus accounts require a campus and cannot have "
                    "a department unit."
                )

        elif self.scope == self.Scope.DEPARTMENT:
            if not self.department_unit_id:
                raise ValidationError(
                    "Department accounts must belong to a department unit."
                )

            unit = self.department_unit

            if unit.scope == "CAMPUS":
                if self.campus_id != unit.campus_id:
                    raise ValidationError(
                        "The account campus must match the department campus."
                    )
            elif unit.scope == "OVERALL":
                if self.campus_id:
                    raise ValidationError(
                        "An Overall department account cannot have a campus."
                    )
            else:
                raise ValidationError("Invalid department unit scope.")

    @property
    def balance(self):
        totals = self.ledger_entries.aggregate(
            money_in=Sum(
                "amount",
                filter=models.Q(entry_type=LedgerEntry.EntryType.MONEY_IN),
            ),
            money_out=Sum(
                "amount",
                filter=models.Q(entry_type=LedgerEntry.EntryType.MONEY_OUT),
            ),
        )

        money_in = totals["money_in"] or Decimal("0.00")
        money_out = totals["money_out"] or Decimal("0.00")
        return money_in - money_out

    def __str__(self):
        return f"{self.code} — {self.name}"


class Contribution(models.Model):
    class Category(models.TextChoices):
        TITHE = "TITHE", "Tithe"
        LOCAL_BUDGET = "LOCAL_BUDGET", "Local Church Budget"
        SABBATH_OFFERING = "SABBATH_OFFERING", "Sabbath Offering"
        BUILDING_FUND = "BUILDING_FUND", "Building Fund"
        SPECIAL_OFFERING = "SPECIAL_OFFERING", "Special Offering"
        CUSTOM = "CUSTOM", "Other Contribution"

    class PaymentMethod(models.TextChoices):
        MPESA = "MPESA", "M-Pesa"
        CASH = "CASH", "Cash"
        BANK = "BANK", "Bank"
        OTHER = "OTHER", "Other"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        VERIFYING = "VERIFYING", "Awaiting Verification"
        PAID = "PAID", "Confirmed"
        FAILED = "FAILED", "Failed"
        CANCELLED = "CANCELLED", "Cancelled"

    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    contributor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="contributions",
        null=True,
        blank=True,
    )
    account = models.ForeignKey(
        FinancialAccount,
        on_delete=models.PROTECT,
        related_name="contributions",
    )

    category = models.CharField(max_length=30, choices=Category.choices)
    custom_category = models.CharField(max_length=100, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)

    payment_method = models.CharField(
        max_length=10,
        choices=PaymentMethod.choices,
    )
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.PENDING,
    )

    phone_number = models.CharField(max_length=20, blank=True)
    account_reference = models.CharField(max_length=30, blank=True)
    description = models.TextField(blank=True)

    checkout_request_id = models.CharField(max_length=100, blank=True)
    merchant_request_id = models.CharField(max_length=100, blank=True)
    mpesa_receipt_number = models.CharField(
        max_length=30,
        blank=True,
        unique=True,
        null=True,
    )
    mpesa_transaction_date = models.DateTimeField(null=True, blank=True)

    callback_payload = models.JSONField(default=dict, blank=True)
    verification_payload = models.JSONField(default=dict, blank=True)

    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="recorded_contributions",
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [
            models.Index(fields=("status", "created_at")),
            models.Index(fields=("account", "status")),
            models.Index(fields=("contributor", "created_at")),
        ]

    def clean(self):
        super().clean()

        if self.amount <= 0:
            raise ValidationError("Contribution amount must be greater than zero.")

        if self.amount != self.amount.quantize(Decimal("1")):
            raise ValidationError("M-Pesa contributions must be whole KSh amounts.")

        if self.category == self.Category.CUSTOM and not self.custom_category:
            raise ValidationError(
                "Provide a description for a custom contribution category."
            )

        if self.payment_method == self.PaymentMethod.MPESA and not self.phone_number:
            raise ValidationError("An M-Pesa phone number is required.")

        if self.status == self.Status.PAID and not self.paid_at:
            raise ValidationError(
                "A confirmed contribution must have a payment confirmation time."
            )

    def __str__(self):
        return f"{self.reference} — KSh {self.amount}"


class ContributionReceipt(models.Model):
    contribution = models.OneToOneField(
        Contribution,
        on_delete=models.PROTECT,
        related_name="receipt",
    )
    receipt_number = models.CharField(max_length=40, unique=True)
    issued_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.receipt_number


class LedgerEntry(models.Model):
    """
    Append-only financial record.

    A contribution or disbursement creates a ledger entry.
    Existing entries must never be edited or deleted.
    """

    class EntryType(models.TextChoices):
        MONEY_IN = "MONEY_IN", "Money In"
        MONEY_OUT = "MONEY_OUT", "Money Out"

    class SourceType(models.TextChoices):
        CONTRIBUTION = "CONTRIBUTION", "Contribution"
        REQUISITION = "REQUISITION", "Requisition"
        CASH = "CASH", "Cash Transaction"
        ADJUSTMENT = "ADJUSTMENT", "Authorised Adjustment"

    account = models.ForeignKey(
        FinancialAccount,
        on_delete=models.PROTECT,
        related_name="ledger_entries",
    )
    entry_type = models.CharField(max_length=10, choices=EntryType.choices)
    source_type = models.CharField(max_length=15, choices=SourceType.choices)
    source_reference = models.CharField(max_length=100)

    amount = models.DecimalField(max_digits=12, decimal_places=2)
    balance_after = models.DecimalField(max_digits=14, decimal_places=2)

    description = models.CharField(max_length=255, blank=True)

    contributor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="financial_ledger_entries",
    )
    private_contributor_name = models.CharField(max_length=200, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="created_ledger_entries",
    )

    occurred_at = models.DateTimeField(default=timezone.now)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-occurred_at", "-id")
        constraints = [
            models.UniqueConstraint(
                fields=("source_type", "source_reference"),
                name="unique_finance_ledger_source",
            ),
        ]
        indexes = [
            models.Index(fields=("account", "occurred_at")),
            models.Index(fields=("entry_type", "occurred_at")),
        ]

    def clean(self):
        super().clean()

        if self.amount <= 0:
            raise ValidationError("Ledger entry amount must be greater than zero.")

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValidationError("Ledger entries are immutable and cannot be edited.")
        self.full_clean()
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Ledger entries cannot be deleted.")

    def __str__(self):
        return f"{self.get_entry_type_display()} — KSh {self.amount}"


class AccountBalanceSnapshot(models.Model):
    account = models.OneToOneField(
        FinancialAccount,
        on_delete=models.PROTECT,
        related_name="balance_snapshot",
    )
    balance = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    refreshed_at = models.DateTimeField(null=True, blank=True)
    refreshed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="refreshed_financial_balances",
    )

    def __str__(self):
        return f"{self.account} — KSh {self.balance}"


class Requisition(models.Model):
    class Status(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Submitted"
        DEPARTMENT_REVIEW = "DEPARTMENT_REVIEW", "Department Review"
        CAMPUS_REVIEW = "CAMPUS_REVIEW", "Campus Review"
        OVERALL_REVIEW = "OVERALL_REVIEW", "Overall Treasury Review"
        APPROVED = "APPROVED", "Approved for Disbursement"
        DECLINED = "DECLINED", "Declined"
        DISBURSED = "DISBURSED", "Disbursed"

    reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)

    requester = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="financial_requisitions",
    )
    department_unit = models.ForeignKey(
        "church.DepartmentUnit",
        on_delete=models.PROTECT,
        related_name="financial_requisitions",
    )
    account = models.ForeignKey(
        FinancialAccount,
        on_delete=models.PROTECT,
        related_name="requisitions",
    )

    amount = models.DecimalField(max_digits=12, decimal_places=2)
    purpose = models.CharField(max_length=200)
    justification = models.TextField()
    supporting_document = models.FileField(
        upload_to="finance/requisitions/",
        null=True,
        blank=True,
    )

    status = models.CharField(
        max_length=25,
        choices=Status.choices,
        default=Status.SUBMITTED,
    )

    department_endorsed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="endorsed_department_requisitions",
    )
    department_endorsed_at = models.DateTimeField(null=True, blank=True)
    department_note = models.TextField(blank=True)

    campus_treasurer_confirmed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="confirmed_campus_treasurer_requisitions",
    )
    campus_treasurer_confirmed_at = models.DateTimeField(null=True, blank=True)
    campus_treasurer_note = models.TextField(blank=True)

    campus_head_elder_confirmed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="confirmed_campus_elder_requisitions",
    )
    campus_head_elder_confirmed_at = models.DateTimeField(null=True, blank=True)
    campus_head_elder_note = models.TextField(blank=True)

    overall_treasurer_approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="approved_overall_treasurer_requisitions",
    )
    overall_treasurer_approved_at = models.DateTimeField(null=True, blank=True)
    overall_treasurer_note = models.TextField(blank=True)

    overall_head_elder_approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="approved_overall_elder_requisitions",
    )
    overall_head_elder_approved_at = models.DateTimeField(null=True, blank=True)
    overall_head_elder_note = models.TextField(blank=True)

    declined_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="declined_financial_requisitions",
    )
    declined_at = models.DateTimeField(null=True, blank=True)
    decline_reason = models.TextField(blank=True)

    disbursed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="disbursed_financial_requisitions",
    )
    disbursed_at = models.DateTimeField(null=True, blank=True)
    disbursement_reference = models.CharField(max_length=100, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [
            models.Index(fields=("status", "created_at")),
            models.Index(fields=("department_unit", "status")),
        ]

    @property
    def is_campus_requisition(self):
        return self.department_unit.scope == "CAMPUS"

    @property
    def has_both_final_approvals(self):
        return (
            self.overall_treasurer_approved_by_id is not None
            and self.overall_head_elder_approved_by_id is not None
            and self.overall_treasurer_approved_by_id
            != self.overall_head_elder_approved_by_id
        )

    def clean(self):
        super().clean()

        if self.amount <= 0:
            raise ValidationError("Requisition amount must be greater than zero.")

        if self.amount != self.amount.quantize(Decimal("1")):
            raise ValidationError("Requisition amounts must be whole KSh amounts.")

        if self.account_id and self.department_unit_id:
            if self.account.scope != FinancialAccount.Scope.DEPARTMENT:
                raise ValidationError(
                    "A requisition must use a department financial account."
                )
            if self.account.department_unit_id != self.department_unit_id:
                raise ValidationError(
                    "The selected account must belong to the requesting department."
                )

        if self.has_both_final_approvals:
            if self.status not in {
                self.Status.APPROVED,
                self.Status.DISBURSED,
            }:
                raise ValidationError(
                    "A requisition with both final approvals must be approved."
                )

    def __str__(self):
        return f"{self.reference} — KSh {self.amount}"


class RequisitionAction(models.Model):
    class Action(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Submitted"
        DEPARTMENT_ENDORSED = "DEPARTMENT_ENDORSED", "Department Endorsed"
        CAMPUS_TREASURER_CONFIRMED = (
            "CAMPUS_TREASURER_CONFIRMED",
            "Campus Treasurer Confirmed",
        )
        CAMPUS_ELDER_CONFIRMED = (
            "CAMPUS_ELDER_CONFIRMED",
            "Campus Head Elder Confirmed",
        )
        OVERALL_TREASURER_APPROVED = (
            "OVERALL_TREASURER_APPROVED",
            "Overall Treasurer Approved",
        )
        OVERALL_HEAD_ELDER_APPROVED = (
            "OVERALL_HEAD_ELDER_APPROVED",
            "Overall Head Elder Approved",
        )
        DECLINED = "DECLINED", "Declined"
        DISBURSED = "DISBURSED", "Disbursed"

    requisition = models.ForeignKey(
        Requisition,
        on_delete=models.PROTECT,
        related_name="actions",
    )
    action = models.CharField(max_length=40, choices=Action.choices)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="requisition_actions",
    )
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("created_at", "id")

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValidationError("Requisition history cannot be edited.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Requisition history cannot be deleted.")


class IdentityDisclosureRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        DECLINED = "DECLINED", "Declined"

    ledger_entry = models.ForeignKey(
        LedgerEntry,
        on_delete=models.PROTECT,
        related_name="identity_disclosure_requests",
    )
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="identity_disclosure_requests",
    )
    reason = models.TextField()

    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="reviewed_identity_disclosures",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    decision_note = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)


class FinanceAuditEvent(models.Model):
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="finance_audit_events",
    )
    action = models.CharField(max_length=100)
    object_type = models.CharField(max_length=100)
    object_reference = models.CharField(max_length=100)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [
            models.Index(fields=("object_type", "object_reference")),
            models.Index(fields=("actor", "created_at")),
        ]

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValidationError("Finance audit records cannot be edited.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Finance audit records cannot be deleted.")


class MpesaCallbackLog(models.Model):
    contribution = models.ForeignKey(
        Contribution,
        on_delete=models.PROTECT,
        related_name="callback_logs",
        null=True,
        blank=True,
    )
    checkout_request_id = models.CharField(max_length=100, blank=True)
    payload = models.JSONField(default=dict)
    processing_error = models.TextField(blank=True)
    received_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-received_at",)