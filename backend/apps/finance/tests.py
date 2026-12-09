
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.test import TestCase

from .models import (
    AccountBalanceSnapshot,
    FinanceAuditEvent,
    FinancialAccount,
    LedgerEntry,
)
from .services import (
    create_ledger_entry,
    record_finance_audit,
    refresh_account_balance,
)


class FinancialAccountTests(TestCase):
    def setUp(self):
        self.account = FinancialAccount.objects.create(
            code="OVERALL-GENERAL",
            name="Overall General Account",
            scope=FinancialAccount.Scope.OVERALL,
        )

    def test_overall_account_creation(self):
        self.assertEqual(
            self.account.scope,
            FinancialAccount.Scope.OVERALL,
        )
        self.assertIsNone(self.account.campus_id)
        self.assertIsNone(self.account.department_unit_id)

    def test_overall_account_rejects_campus_assignment(self):
        self.account.campus_id = 1

        with self.assertRaises(ValidationError):
            self.account.full_clean()

    def test_new_account_has_zero_balance(self):
        self.assertEqual(
            self.account.balance,
            Decimal("0.00"),
        )


class LedgerEntryTests(TestCase):
    def setUp(self):
        self.account = FinancialAccount.objects.create(
            code="OVERALL-TITHE",
            name="Overall Tithe Account",
            scope=FinancialAccount.Scope.OVERALL,
        )

    def create_money_in(self, reference, amount):
        return create_ledger_entry(
            account=self.account,
            entry_type=LedgerEntry.EntryType.MONEY_IN,
            source_type=LedgerEntry.SourceType.CONTRIBUTION,
            source_reference=reference,
            amount=amount,
            description="Test contribution",
        )

    def test_money_in_increases_account_balance(self):
        entry = self.create_money_in(
            "CONTRIBUTION-001",
            Decimal("500.00"),
        )

        self.account.refresh_from_db()

        self.assertEqual(
            self.account.balance,
            Decimal("500.00"),
        )
        self.assertEqual(
            entry.balance_after,
            Decimal("500.00"),
        )

    def test_money_out_decreases_account_balance(self):
        self.create_money_in(
            "CONTRIBUTION-002",
            Decimal("1000.00"),
        )

        entry = create_ledger_entry(
            account=self.account,
            entry_type=LedgerEntry.EntryType.MONEY_OUT,
            source_type=LedgerEntry.SourceType.REQUISITION,
            source_reference="REQUISITION-001",
            amount=Decimal("300.00"),
            description="Test disbursement",
        )

        self.account.refresh_from_db()

        self.assertEqual(
            self.account.balance,
            Decimal("700.00"),
        )
        self.assertEqual(
            entry.balance_after,
            Decimal("700.00"),
        )

    def test_duplicate_source_returns_existing_entry(self):
        first = self.create_money_in(
            "CONTRIBUTION-003",
            Decimal("750.00"),
        )

        second = self.create_money_in(
            "CONTRIBUTION-003",
            Decimal("750.00"),
        )

        self.assertEqual(first.pk, second.pk)
        self.assertEqual(LedgerEntry.objects.count(), 1)
        self.assertEqual(
            self.account.balance,
            Decimal("750.00"),
        )

    def test_duplicate_source_with_different_amount_is_rejected(self):
        self.create_money_in(
            "CONTRIBUTION-004",
            Decimal("750.00"),
        )

        with self.assertRaises(ValidationError):
            self.create_money_in(
                "CONTRIBUTION-004",
                Decimal("900.00"),
            )

        self.assertEqual(LedgerEntry.objects.count(), 1)

    def test_zero_or_negative_transaction_is_rejected(self):
        with self.assertRaises(ValidationError):
            self.create_money_in(
                "CONTRIBUTION-005",
                Decimal("0.00"),
            )

        with self.assertRaises(ValidationError):
            self.create_money_in(
                "CONTRIBUTION-006",
                Decimal("-100.00"),
            )

        self.assertEqual(LedgerEntry.objects.count(), 0)

    def test_ledger_entry_cannot_be_edited(self):
        entry = self.create_money_in(
            "CONTRIBUTION-007",
            Decimal("500.00"),
        )

        entry.description = "Altered description"

        with self.assertRaises(ValidationError):
            entry.save()

    def test_ledger_entry_cannot_be_deleted(self):
        entry = self.create_money_in(
            "CONTRIBUTION-008",
            Decimal("500.00"),
        )

        with self.assertRaises(ValidationError):
            entry.delete()

        self.assertTrue(
            LedgerEntry.objects.filter(pk=entry.pk).exists()
        )

    def test_ledger_entry_creates_balance_snapshot(self):
        self.create_money_in(
            "CONTRIBUTION-009",
            Decimal("1200.00"),
        )

        snapshot = AccountBalanceSnapshot.objects.get(
            account=self.account
        )

        self.assertEqual(
            snapshot.balance,
            Decimal("1200.00"),
        )
        self.assertIsNotNone(snapshot.refreshed_at)


class FinanceServiceTests(TestCase):
    def setUp(self):
        self.account = FinancialAccount.objects.create(
            code="OVERALL-BUILDING",
            name="Building Fund",
            scope=FinancialAccount.Scope.OVERALL,
        )

    def test_manual_balance_refresh_recalculates_snapshot(self):
        create_ledger_entry(
            account=self.account,
            entry_type=LedgerEntry.EntryType.MONEY_IN,
            source_type=LedgerEntry.SourceType.CONTRIBUTION,
            source_reference="BUILDING-001",
            amount=Decimal("2500.00"),
        )

        snapshot = refresh_account_balance(
            account=self.account,
        )

        self.assertEqual(
            snapshot.balance,
            Decimal("2500.00"),
        )
        self.assertIsNotNone(snapshot.refreshed_at)

    def test_balance_refresh_creates_audit_event(self):
        refresh_account_balance(
            account=self.account,
        )

        self.assertTrue(
            FinanceAuditEvent.objects.filter(
                action="ACCOUNT_BALANCE_REFRESHED",
                object_reference=self.account.code,
            ).exists()
        )

    def test_finance_audit_event_records_action(self):
        event = record_finance_audit(
            actor=None,
            action="TEST_FINANCE_ACTION",
            object_type="FinancialAccount",
            object_reference=self.account.code,
            details={"purpose": "Testing"},
        )

        self.assertEqual(
            event.action,
            "TEST_FINANCE_ACTION",
        )
        self.assertEqual(
            event.details["purpose"],
            "Testing",
        )
