from rest_framework import serializers

from apps.accounts.leadership_models import LeadershipAppointment

from apps.finance.models import (
    AccountBalanceSnapshot,
    Contribution,
    FinancialAccount,
    LedgerEntry,
)
from apps.finance.api.permissions import can_view_contributor_identity


class FinancialAccountSerializer(serializers.ModelSerializer):
    balance = serializers.SerializerMethodField()
    refreshed_at = serializers.SerializerMethodField()
    campus_name = serializers.CharField(
        source="campus.name",
        read_only=True,
        default=None,
    )
    department_name = serializers.CharField(
        source="department_unit.department.name",
        read_only=True,
        default=None,
    )

    class Meta:
        model = FinancialAccount
        fields = (
            "id",
            "code",
            "name",
            "scope",
            "campus",
            "campus_name",
            "department_unit",
            "department_name",
            "description",
            "balance",
            "refreshed_at",
            "is_active",
            "created_at",
        )
        read_only_fields = fields

    def get_balance(self, obj):
        snapshot = getattr(obj, "balance_snapshot", None)
        if snapshot and snapshot.refreshed_at:
            return snapshot.balance
        return obj.balance

    def get_refreshed_at(self, obj):
        snapshot = getattr(obj, "balance_snapshot", None)
        return snapshot.refreshed_at if snapshot else None


class LedgerEntrySerializer(serializers.ModelSerializer):
    account_name = serializers.CharField(
        source="account.name",
        read_only=True,
    )
    account_code = serializers.CharField(
        source="account.code",
        read_only=True,
    )
    contributor_name = serializers.SerializerMethodField()

    class Meta:
        model = LedgerEntry
        fields = (
            "id",
            "account",
            "account_name",
            "account_code",
            "entry_type",
            "source_type",
            "source_reference",
            "amount",
            "balance_after",
            "description",
            "contributor_name",
            "occurred_at",
            "created_at",
        )
        read_only_fields = fields

    def get_contributor_name(self, obj):
        user = self.context["request"].user

        if not can_view_contributor_identity(user, obj):
            return None

        if obj.contributor:
            full_name = (
                f"{obj.contributor.first_name} "
                f"{obj.contributor.last_name}"
            ).strip()
            return full_name or obj.contributor.email

        return obj.private_contributor_name or None


class ContributionSerializer(serializers.ModelSerializer):
    account_name = serializers.CharField(
        source="account.name",
        read_only=True,
    )
    receipt_number = serializers.SerializerMethodField()

    class Meta:
        model = Contribution
        fields = (
            "id",
            "reference",
            "account",
            "account_name",
            "category",
            "custom_category",
            "amount",
            "payment_method",
            "status",
            "account_reference",
            "description",
            "mpesa_receipt_number",
            "receipt_number",
            "created_at",
            "paid_at",
        )
        read_only_fields = fields

    def get_receipt_number(self, obj):
        if obj.status != Contribution.Status.PAID:
            return None

        receipt = getattr(obj, "receipt", None)
        return receipt.receipt_number if receipt else None