
from django.urls import path

from .views import (
    AccountBalanceRefreshView,
    FinancialAccountDetailView,
    FinancialAccountListView,
    LedgerEntryDetailView,
    LedgerEntryListView,
    MyContributionListView,
    OverallContributionListView,
)
from .payment_views import (
    InitiateContributionView,
    MpesaCallbackView,
)


urlpatterns = [
    # Financial accounts
    path(
        "finance/accounts/",
        FinancialAccountListView.as_view(),
        name="finance-account-list",
    ),
    path(
        "finance/accounts/<int:pk>/",
        FinancialAccountDetailView.as_view(),
        name="finance-account-detail",
    ),
    path(
        "finance/accounts/<int:pk>/refresh-balance/",
        AccountBalanceRefreshView.as_view(),
        name="finance-account-refresh",
    ),

    # Financial ledger
    path(
        "finance/ledger/",
        LedgerEntryListView.as_view(),
        name="finance-ledger-list",
    ),
    path(
        "finance/ledger/<int:pk>/",
        LedgerEntryDetailView.as_view(),
        name="finance-ledger-detail",
    ),

    # Contributions
    path(
        "finance/contributions/mine/",
        MyContributionListView.as_view(),
        name="finance-my-contributions",
    ),
    path(
        "finance/contributions/overall/",
        OverallContributionListView.as_view(),
        name="finance-overall-contributions",
    ),
    path(
        "finance/contributions/initiate/",
        InitiateContributionView.as_view(),
        name="finance-contribution-initiate",
    ),

    # Safaricom Daraja callback
    path(
        "finance/mpesa/callback/<str:callback_token>/",
        MpesaCallbackView.as_view(),
        name="finance-mpesa-callback",
    ),
]
