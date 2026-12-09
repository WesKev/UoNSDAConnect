
from decimal import Decimal

from django.urls import reverse
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.models import Campus
from apps.finance.models import (
    AccountBalanceSnapshot,
    Contribution,
    FinanceAuditEvent,
    FinancialAccount,
    LedgerEntry,
)
from apps.finance.services import create_ledger_entry


class FinanceAPIPermissionTests(APITestCase):
    def setUp(self):
        self.campus = Campus.objects.create(
            name="Main Campus",
            code="MAIN",
        )

        self.overall_account = FinancialAccount.objects.create(
            code="OVERALL-GENERAL",
            name="Overall General Fund",
            scope=FinancialAccount.Scope.OVERALL,
        )

        self.campus_account = FinancialAccount.objects.create(
            code="MAIN-GENERAL",
            name="Main Campus General Fund",
            scope=FinancialAccount.Scope.CAMPUS,
            campus=self.campus,
        )

        self.member = self.create_user(
            "member@example.com",
            "254700000001",
            "Ordinary",
            "Member",
        )

        self.overall_treasurer = self.create_user(
            "overall.treasurer@example.com",
            "254700000002",
            "Overall",
            "Treasurer",
        )

        self.overall_assistant = self.create_user(
            "overall.assistant@example.com",
            "254700000003",
            "Overall",
            "Assistant",
        )

        self.overall_finance_elder = self.create_user(
            "overall.elder@example.com",
            "254700000004",
            "Overall",
            "Finance Elder",
        )

        self.campus_treasurer = self.create_user(
            "campus.treasurer@example.com",
            "254700000005",
            "Campus",
            "Treasurer",
        )

        self.campus_assistant = self.create_user(
            "campus.assistant@example.com",
            "254700000006",
            "Campus",
            "Assistant",
        )

        self.campus_finance_elder = self.create_user(
            "campus.elder@example.com",
            "254700000007",
            "Campus",
            "Finance Elder",
        )

        self.appoint(
            self.overall_treasurer,
            LeadershipAppointment.Role.OVERALL_TREASURER,
            LeadershipAppointment.Scope.OVERALL,
        )

        self.appoint(
            self.overall_assistant,
            LeadershipAppointment.Role.OVERALL_ASSISTANT_TREASURER,
            LeadershipAppointment.Scope.OVERALL,
        )

        self.appoint(
            self.overall_finance_elder,
            LeadershipAppointment.Role.OVERALL_FINANCE_ELDER,
            LeadershipAppointment.Scope.OVERALL,
        )

        self.appoint(
            self.campus_treasurer,
            LeadershipAppointment.Role.CAMPUS_TREASURER,
            LeadershipAppointment.Scope.CAMPUS,
            campus=self.campus,
        )

        self.appoint(
            self.campus_assistant,
            LeadershipAppointment.Role.CAMPUS_ASSISTANT_TREASURER,
            LeadershipAppointment.Scope.CAMPUS,
            campus=self.campus,
        )

        self.appoint(
            self.campus_finance_elder,
            LeadershipAppointment.Role.CAMPUS_FINANCE_ELDER,
            LeadershipAppointment.Scope.CAMPUS,
            campus=self.campus,
        )

    @staticmethod
    def create_user(email, phone, first_name, last_name):
        return User.objects.create_user(
            email=email,
            phone=phone,
            password="TestPassword123!",
            first_name=first_name,
            last_name=last_name,
        )

    @staticmethod
    def appoint(user, role, scope, campus=None):
        return LeadershipAppointment.objects.create(
            user=user,
            role=role,
            scope=scope,
            campus=campus,
            starts_on=timezone.localdate(),
            is_active=True,
        )

    def authenticate_as(self, user):
        self.client.force_authenticate(user=user)

    def create_ledger_entry(
        self,
        account,
        contributor=None,
        reference="TEST-REFERENCE",
        private_name="Private Contributor",
    ):
        return create_ledger_entry(
            account=account,
            entry_type=LedgerEntry.EntryType.MONEY_IN,
            source_type=LedgerEntry.SourceType.ADJUSTMENT,
            source_reference=reference,
            amount=Decimal("500.00"),
            description="Test financial entry",
            contributor=contributor,
            private_contributor_name=private_name,
        )

    def create_contribution(self, contributor, reference=""):
        return Contribution.objects.create(
            contributor=contributor,
            account=self.overall_account,
            category=Contribution.Category.TITHE,
            amount=Decimal("500.00"),
            payment_method=Contribution.PaymentMethod.MPESA,
            status=Contribution.Status.PENDING,
            phone_number="254700000001",
            account_reference=reference,
        )

    # ---------------------------------------------------------
    # Financial account permissions
    # ---------------------------------------------------------

    def test_ordinary_member_cannot_view_financial_accounts(self):
        self.authenticate_as(self.member)

        response = self.client.get(
            reverse("finance-account-list")
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["results"]), 0)

    def test_overall_treasurer_can_view_overall_account(self):
        self.authenticate_as(self.overall_treasurer)

        response = self.client.get(
            reverse("finance-account-list")
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        account_ids = [
            item["id"] for item in response.data["results"]
        ]

        self.assertIn(self.overall_account.pk, account_ids)

    def test_campus_treasurer_can_view_own_campus_account(self):
        self.authenticate_as(self.campus_treasurer)

        response = self.client.get(
            reverse("finance-account-list")
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        account_ids = [
            item["id"] for item in response.data["results"]
        ]

        self.assertIn(self.campus_account.pk, account_ids)
        self.assertNotIn(self.overall_account.pk, account_ids)

    def test_campus_finance_elder_can_view_campus_balance(self):
        self.authenticate_as(self.campus_finance_elder)

        response = self.client.get(
            reverse(
                "finance-account-detail",
                kwargs={"pk": self.campus_account.pk},
            )
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_ordinary_member_cannot_view_account_detail(self):
        self.authenticate_as(self.member)

        response = self.client.get(
            reverse(
                "finance-account-detail",
                kwargs={"pk": self.overall_account.pk},
            )
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    # ---------------------------------------------------------
    # Ledger permissions
    # ---------------------------------------------------------

    def test_campus_treasurer_can_view_campus_ledger(self):
        entry = self.create_ledger_entry(
            self.campus_account,
            reference="CAMPUS-LEDGER-001",
        )

        self.authenticate_as(self.campus_treasurer)

        response = self.client.get(
            reverse("finance-ledger-list")
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        entry_ids = [
            item["id"] for item in response.data["results"]
        ]

        self.assertIn(entry.pk, entry_ids)

    def test_campus_finance_elder_cannot_view_campus_ledger(self):
        self.create_ledger_entry(
            self.campus_account,
            reference="CAMPUS-LEDGER-002",
        )

        self.authenticate_as(self.campus_finance_elder)

        response = self.client.get(
            reverse("finance-ledger-list")
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["results"]), 0)

    def test_campus_finance_elder_cannot_view_ledger_detail(self):
        entry = self.create_ledger_entry(
            self.campus_account,
            reference="CAMPUS-LEDGER-003",
        )

        self.authenticate_as(self.campus_finance_elder)

        response = self.client.get(
            reverse(
                "finance-ledger-detail",
                kwargs={"pk": entry.pk},
            )
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_campus_treasurer_cannot_see_contributor_identity(self):
        entry = self.create_ledger_entry(
            self.campus_account,
            contributor=self.member,
            reference="CAMPUS-PRIVACY-001",
            private_name="Confidential Contributor",
        )

        self.authenticate_as(self.campus_treasurer)

        response = self.client.get(
            reverse(
                "finance-ledger-detail",
                kwargs={"pk": entry.pk},
            )
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.data["contributor_name"])

    def test_overall_treasurer_can_see_contributor_identity(self):
        entry = self.create_ledger_entry(
            self.overall_account,
            contributor=self.member,
            reference="OVERALL-PRIVACY-001",
            private_name="Confidential Contributor",
        )

        self.authenticate_as(self.overall_treasurer)

        response = self.client.get(
            reverse(
                "finance-ledger-detail",
                kwargs={"pk": entry.pk},
            )
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data["contributor_name"],
            "Ordinary Member",
        )

    # ---------------------------------------------------------
    # Contribution permissions
    # ---------------------------------------------------------

    def test_member_can_only_view_own_contributions(self):
        own_contribution = self.create_contribution(
            self.member,
            reference="OWN-CONTRIBUTION",
        )

        another_contribution = self.create_contribution(
            self.overall_treasurer,
            reference="OTHER-CONTRIBUTION",
        )

        self.authenticate_as(self.member)

        response = self.client.get(
            reverse("finance-my-contributions")
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        contribution_ids = [
            item["id"] for item in response.data["results"]
        ]

        self.assertIn(own_contribution.pk, contribution_ids)
        self.assertNotIn(another_contribution.pk, contribution_ids)

    def test_ordinary_member_cannot_view_overall_contributions(self):
        self.authenticate_as(self.member)

        response = self.client.get(
            reverse("finance-overall-contributions")
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_overall_treasurer_can_view_overall_contributions(self):
        self.create_contribution(self.member)

        self.authenticate_as(self.overall_treasurer)

        response = self.client.get(
            reverse("finance-overall-contributions")
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data["results"]), 1)

    # ---------------------------------------------------------
    # Balance refresh permissions and audit
    # ---------------------------------------------------------

    def test_overall_treasurer_can_refresh_overall_balance(self):
        self.create_ledger_entry(
            self.overall_account,
            reference="OVERALL-REFRESH-001",
        )

        snapshot = AccountBalanceSnapshot.objects.get(
            account=self.overall_account
        )
        snapshot.balance = Decimal("9999.00")
        snapshot.save()

        self.authenticate_as(self.overall_treasurer)

        response = self.client.post(
            reverse(
                "finance-account-refresh",
                kwargs={"pk": self.overall_account.pk},
            )
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["balance"], "500.00")

        snapshot.refresh_from_db()

        self.assertEqual(snapshot.balance, Decimal("500.00"))
        self.assertEqual(
            snapshot.refreshed_by,
            self.overall_treasurer,
        )

        self.assertTrue(
            FinanceAuditEvent.objects.filter(
                actor=self.overall_treasurer,
                action="ACCOUNT_BALANCE_REFRESHED",
                object_type="FinancialAccount",
                object_reference=self.overall_account.code,
            ).exists()
        )

    def test_overall_assistant_treasurer_can_refresh_overall_balance(self):
        self.authenticate_as(self.overall_assistant)

        response = self.client.post(
            reverse(
                "finance-account-refresh",
                kwargs={"pk": self.overall_account.pk},
            )
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_campus_treasurer_can_refresh_campus_balance(self):
        self.authenticate_as(self.campus_treasurer)

        response = self.client.post(
            reverse(
                "finance-account-refresh",
                kwargs={"pk": self.campus_account.pk},
            )
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_campus_assistant_treasurer_can_refresh_campus_balance(self):
        self.authenticate_as(self.campus_assistant)

        response = self.client.post(
            reverse(
                "finance-account-refresh",
                kwargs={"pk": self.campus_account.pk},
            )
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_overall_finance_elder_cannot_refresh_balance(self):
        self.authenticate_as(self.overall_finance_elder)

        response = self.client.post(
            reverse(
                "finance-account-refresh",
                kwargs={"pk": self.overall_account.pk},
            )
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_campus_finance_elder_cannot_refresh_balance(self):
        self.authenticate_as(self.campus_finance_elder)

        response = self.client.post(
            reverse(
                "finance-account-refresh",
                kwargs={"pk": self.campus_account.pk},
            )
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_ordinary_member_cannot_refresh_balance(self):
        self.authenticate_as(self.member)

        response = self.client.post(
            reverse(
                "finance-account-refresh",
                kwargs={"pk": self.overall_account.pk},
            )
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )
