from decimal import Decimal
from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.test import TestCase

from .models import (
    Contribution,
    ContributionReceipt,
    FinancialAccount,
    LedgerEntry,
    MpesaCallbackLog,
)
from .payment_services import (
    initiate_contribution,
    normalize_kenyan_phone,
    process_mpesa_callback,
)


class KenyanPhoneNumberTests(TestCase):
    def test_normalizes_local_number(self):
        self.assertEqual(
            normalize_kenyan_phone("0712 345 678"),
            "254712345678",
        )

    def test_normalizes_international_number(self):
        self.assertEqual(
            normalize_kenyan_phone("+254712345678"),
            "254712345678",
        )

    def test_rejects_invalid_number(self):
        with self.assertRaises(ValidationError):
            normalize_kenyan_phone("12345")


class MpesaContributionTests(TestCase):
    def setUp(self):
        self.account = FinancialAccount.objects.create(
            code="MPESA-TEST",
            name="M-Pesa Test Account",
            scope=FinancialAccount.Scope.OVERALL,
        )

    @patch("apps.finance.payment_services.initiate_stk_push")
    def test_successful_stk_initiation_creates_verifying_contribution(
        self,
        mock_stk,
    ):
        mock_stk.return_value = {
            "CheckoutRequestID": "ws_CO_TEST_001",
            "MerchantRequestID": "merchant_test_001",
        }

        contribution = initiate_contribution(
            contributor=None,
            account=self.account,
            category=Contribution.Category.TITHE,
            amount=Decimal("500"),
            phone_number="0712345678",
        )

        self.assertEqual(
            contribution.status,
            Contribution.Status.VERIFYING,
        )
        self.assertEqual(
            contribution.checkout_request_id,
            "ws_CO_TEST_001",
        )
        self.assertEqual(
            contribution.phone_number,
            "254712345678",
        )
        self.assertEqual(
            contribution.amount,
            Decimal("500"),
        )

    def create_contribution(self, status=Contribution.Status.VERIFYING):
        return Contribution.objects.create(
            account=self.account,
            category=Contribution.Category.TITHE,
            amount=Decimal("500"),
            payment_method=Contribution.PaymentMethod.MPESA,
            status=status,
            phone_number="254712345678",
            checkout_request_id="ws_CO_TEST_002",
        )

    def successful_callback(self):
        return {
            "Body": {
                "stkCallback": {
                    "MerchantRequestID": "merchant_test_002",
                    "CheckoutRequestID": "ws_CO_TEST_002",
                    "ResultCode": 0,
                    "ResultDesc": "The service request is processed successfully.",
                    "CallbackMetadata": {
                        "Item": [
                            {"Name": "Amount", "Value": 500},
                            {
                                "Name": "MpesaReceiptNumber",
                                "Value": "TESTRECEIPT001",
                            },
                            {
                                "Name": "PhoneNumber",
                                "Value": 254712345678,
                            },
                            {
                                "Name": "TransactionDate",
                                "Value": "20261209230000",
                            },
                        ]
                    },
                }
            }
        }

    @patch("apps.finance.payment_services.query_stk_push")
    def test_successful_callback_confirms_contribution(
        self,
        mock_query,
    ):
        contribution = self.create_contribution()

        mock_query.return_value = {
            "ResponseCode": "0",
            "ResultCode": "0",
            "ResultDesc": "The service request is processed successfully.",
        }

        process_mpesa_callback(self.successful_callback())

        contribution.refresh_from_db()

        self.assertEqual(
            contribution.status,
            Contribution.Status.PAID,
        )
        self.assertEqual(
            contribution.mpesa_receipt_number,
            "TESTRECEIPT001",
        )
        self.assertTrue(
            ContributionReceipt.objects.filter(
                contribution=contribution,
            ).exists()
        )
        self.assertEqual(
            LedgerEntry.objects.filter(
                source_reference=str(contribution.reference),
            ).count(),
            1,
        )

    @patch("apps.finance.payment_services.query_stk_push")
    def test_repeated_successful_callback_does_not_duplicate_payment(
        self,
        mock_query,
    ):
        contribution = self.create_contribution()

        mock_query.return_value = {
            "ResponseCode": "0",
            "ResultCode": "0",
            "ResultDesc": "Success",
        }

        callback = self.successful_callback()

        process_mpesa_callback(callback)
        process_mpesa_callback(callback)

        contribution.refresh_from_db()

        self.assertEqual(
            contribution.status,
            Contribution.Status.PAID,
        )
        self.assertEqual(
            ContributionReceipt.objects.filter(
                contribution=contribution,
            ).count(),
            1,
        )
        self.assertEqual(
            LedgerEntry.objects.filter(
                source_reference=str(contribution.reference),
            ).count(),
            1,
        )
        self.assertEqual(
            MpesaCallbackLog.objects.filter(
                checkout_request_id="ws_CO_TEST_002",
            ).count(),
            2,
        )

    @patch("apps.finance.payment_services.query_stk_push")
    def test_failed_callback_marks_contribution_failed(
        self,
        mock_query,
    ):
        contribution = self.create_contribution()

        callback = {
            "Body": {
                "stkCallback": {
                    "CheckoutRequestID": "ws_CO_TEST_002",
                    "ResultCode": 1032,
                    "ResultDesc": "Request cancelled by user.",
                }
            }
        }

        process_mpesa_callback(callback)

        contribution.refresh_from_db()

        self.assertEqual(
            contribution.status,
            Contribution.Status.FAILED,
        )
        self.assertEqual(LedgerEntry.objects.count(), 0)
        mock_query.assert_not_called()

    @patch("apps.finance.payment_services.query_stk_push")
    def test_late_failed_callback_does_not_change_cancelled_status(
        self,
        mock_query,
    ):
        contribution = self.create_contribution(
            status=Contribution.Status.CANCELLED,
        )

        callback = {
            "Body": {
                "stkCallback": {
                    "CheckoutRequestID": "ws_CO_TEST_002",
                    "ResultCode": 1032,
                    "ResultDesc": "Request cancelled by user.",
                }
            }
        }

        process_mpesa_callback(callback)

        contribution.refresh_from_db()

        self.assertEqual(
            contribution.status,
            Contribution.Status.CANCELLED,
        )
        self.assertEqual(LedgerEntry.objects.count(), 0)
        mock_query.assert_not_called()