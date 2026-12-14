
from django.shortcuts import get_object_or_404

from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.finance.models import (
    Contribution,
    FinancialAccount,
    LedgerEntry,
)
from apps.finance.services import refresh_account_balance

from .permissions import (
    OVERALL_FINANCE_ROLES,
    can_refresh_account_balance,
    can_view_account_balance,
    can_view_ledger_entry,
    has_overall_role,
)
from .serializers import (
    ContributionSerializer,
    FinancialAccountSerializer,
    LedgerEntrySerializer,
)


class ContributionAccountOptionsView(APIView):
    """
    Return active contribution destinations without exposing account balances.
    Available to every authenticated member.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        accounts = FinancialAccount.objects.filter(
            is_active=True,
        ).order_by("scope", "name")

        return Response([
            {
                "id": account.pk,
                "code": account.code,
                "name": account.name,
                "scope": account.scope,
            }
            for account in accounts
        ])


class FinancialAccountListView(generics.ListAPIView):
    """
    List financial accounts whose balances the user is authorised to view.
    """

    serializer_class = FinancialAccountSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        accounts = FinancialAccount.objects.filter(
            is_active=True
        ).select_related(
            "campus",
            "department_unit",
            "department_unit__department",
            "balance_snapshot",
        )

        return [
            account
            for account in accounts
            if can_view_account_balance(self.request.user, account)
        ]


class FinancialAccountDetailView(generics.RetrieveAPIView):
    """
    Retrieve one financial account if the user can view its balance.
    """

    serializer_class = FinancialAccountSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return FinancialAccount.objects.filter(
            is_active=True
        ).select_related(
            "campus",
            "department_unit",
            "department_unit__department",
            "balance_snapshot",
        )

    def get_object(self):
        account = get_object_or_404(
            self.filter_queryset(self.get_queryset()),
            pk=self.kwargs["pk"],
        )

        if not can_view_account_balance(self.request.user, account):
            raise PermissionDenied(
                "You are not authorised to view this account."
            )

        return account


class AccountBalanceRefreshView(APIView):
    """
    Recalculate an account balance from its immutable ledger entries.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        account = get_object_or_404(
            FinancialAccount,
            pk=pk,
            is_active=True,
        )

        if not can_refresh_account_balance(request.user, account):
            raise PermissionDenied(
                "You are not authorised to refresh this account balance."
            )

        snapshot = refresh_account_balance(
            account=account,
            refreshed_by=request.user,
        )

        return Response(
            {
                "message": "Account balance refreshed successfully.",
                "account": {
                    "id": account.pk,
                    "code": account.code,
                    "name": account.name,
                },
                "balance": str(snapshot.balance),
                "refreshed_at": snapshot.refreshed_at,
            },
            status=status.HTTP_200_OK,
        )


class LedgerEntryListView(generics.ListAPIView):
    """
    List ledger entries visible to the authenticated user.
    """

    serializer_class = LedgerEntrySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        entries = LedgerEntry.objects.select_related(
            "account",
            "contributor",
            "created_by",
        )

        return [
            entry
            for entry in entries
            if can_view_ledger_entry(self.request.user, entry)
        ]


class LedgerEntryDetailView(generics.RetrieveAPIView):
    """
    Retrieve one ledger entry if the user is authorised to view it.
    """

    serializer_class = LedgerEntrySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return LedgerEntry.objects.select_related(
            "account",
            "contributor",
            "created_by",
        )

    def get_object(self):
        entry = get_object_or_404(
            self.filter_queryset(self.get_queryset()),
            pk=self.kwargs["pk"],
        )

        if not can_view_ledger_entry(self.request.user, entry):
            raise PermissionDenied(
                "You are not authorised to view this ledger entry."
            )

        return entry


class MyContributionListView(generics.ListAPIView):
    """
    List only the authenticated user's own contributions.
    """

    serializer_class = ContributionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Contribution.objects.filter(
            contributor=self.request.user,
        ).select_related(
            "account",
            "receipt",
        ).order_by("-created_at")


class OverallContributionListView(generics.ListAPIView):
    """
    List contributions across the organisation.

    Access is restricted to overall finance leadership and staff.
    """

    serializer_class = ContributionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user

        if not (
            user.is_staff
            or user.is_superuser
            or has_overall_role(user, OVERALL_FINANCE_ROLES)
        ):
            raise PermissionDenied(
                "You are not authorised to view overall contributions."
            )

        return Contribution.objects.select_related(
            "account",
            "receipt",
            "contributor",
        ).order_by("-created_at")
