from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from .models import (
    AccountBalanceSnapshot,
    FinanceAuditEvent,
    FinancialAccount,
    LedgerEntry,
)


@transaction.atomic
def create_ledger_entry(
    *,
    account,
    entry_type,
    source_type,
    source_reference,
    amount,
    description="",
    contributor=None,
    private_contributor_name="",
    created_by=None,
    occurred_at=None,
):
    """
    Create one immutable ledger entry.

    A source reference can only be posted once. This protects against
    duplicate callbacks and repeated disbursement requests.
    """
    amount = Decimal(str(amount))

    if amount <= 0:
        raise ValidationError("The transaction amount must be greater than zero.")

    existing = LedgerEntry.objects.filter(
        source_type=source_type,
        source_reference=str(source_reference),
    ).first()

    if existing:
        if (
            existing.account_id != account.pk
            or existing.entry_type != entry_type
            or existing.amount != amount
        ):
            raise ValidationError(
                "This source reference has already been used for another transaction."
            )
        return existing

    # Lock the account row while calculating and recording its new balance.
    locked_account = FinancialAccount.objects.select_for_update().get(
        pk=account.pk
    )

    current_balance = locked_account.balance

    if entry_type == LedgerEntry.EntryType.MONEY_IN:
        new_balance = current_balance + amount
    elif entry_type == LedgerEntry.EntryType.MONEY_OUT:
        new_balance = current_balance - amount
    else:
        raise ValidationError("Invalid ledger entry type.")

    entry = LedgerEntry(
        account=locked_account,
        entry_type=entry_type,
        source_type=source_type,
        source_reference=str(source_reference),
        amount=amount,
        balance_after=new_balance,
        description=description,
        contributor=contributor,
        private_contributor_name=private_contributor_name,
        created_by=created_by,
        occurred_at=occurred_at or timezone.now(),
    )
    entry.save()

    AccountBalanceSnapshot.objects.update_or_create(
        account=locked_account,
        defaults={
            "balance": new_balance,
            "refreshed_at": timezone.now(),
            "refreshed_by": created_by,
        },
    )

    return entry


def record_finance_audit(
    *,
    actor,
    action,
    object_type,
    object_reference,
    details=None,
):
    return FinanceAuditEvent.objects.create(
        actor=actor,
        action=action,
        object_type=object_type,
        object_reference=str(object_reference),
        details=details or {},
    )


@transaction.atomic
def refresh_account_balance(*, account, refreshed_by=None):
    """
    Recalculate one account's balance from its immutable ledger entries.
    """
    locked_account = FinancialAccount.objects.select_for_update().get(
        pk=account.pk
    )

    balance = locked_account.balance

    snapshot, _ = AccountBalanceSnapshot.objects.update_or_create(
        account=locked_account,
        defaults={
            "balance": balance,
            "refreshed_at": timezone.now(),
            "refreshed_by": refreshed_by,
        },
    )

    record_finance_audit(
        actor=refreshed_by,
        action="ACCOUNT_BALANCE_REFRESHED",
        object_type="FinancialAccount",
        object_reference=locked_account.code,
        details={
            "balance": str(balance),
            "refreshed_at": snapshot.refreshed_at.isoformat(),
        },
    )

    return snapshot


@transaction.atomic
def refresh_all_account_balances(*, accounts, refreshed_by=None):
    """
    Refresh a permitted queryset of accounts.
    """
    snapshots = []

    for account in accounts.select_related(
        "campus",
        "department_unit",
    ):
        snapshots.append(
            refresh_account_balance(
                account=account,
                refreshed_by=refreshed_by,
            )
        )

    return snapshots