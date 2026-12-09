
import secrets

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from decimal import Decimal

from apps.finance.models import FinancialAccount
from apps.finance.payment_services import (
    DarajaError,
    initiate_contribution,
    process_mpesa_callback,
)


class InitiateContributionSerializer(serializers.Serializer):
    account = serializers.PrimaryKeyRelatedField(
        queryset=FinancialAccount.objects.filter(is_active=True)
    )
    category = serializers.ChoiceField(
        choices=[
            "TITHE",
            "LOCAL_BUDGET",
            "SABBATH_OFFERING",
            "BUILDING_FUND",
            "SPECIAL_OFFERING",
            "CUSTOM",
        ]
    )
    amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01"),
    )
    phone_number = serializers.CharField(max_length=20)
    custom_category = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True,
    )
    account_reference = serializers.CharField(
        max_length=30,
        required=False,
        allow_blank=True,
    )
    description = serializers.CharField(
        required=False,
        allow_blank=True,
    )

    def validate(self, attrs):
        if (
            attrs["category"] == "CUSTOM"
            and not attrs.get("custom_category", "").strip()
        ):
            raise serializers.ValidationError({
                "custom_category": (
                    "Provide a description for a custom contribution."
                )
            })

        return attrs


class InitiateContributionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = InitiateContributionSerializer(
            data=request.data
        )
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        account = data.pop("account")

        try:
            contribution = initiate_contribution(
                contributor=request.user,
                account=account,
                **data,
            )

        except DjangoValidationError as exc:
            detail = (
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
            )
            return Response(
                {"detail": detail},
                status=status.HTTP_400_BAD_REQUEST,
            )

        except DarajaError as exc:
            # The service saves the contribution before contacting
            # Daraja. An ambiguous failure must not trigger a blind
            # retry because Safaricom may already have received it.
            contribution_reference = getattr(
                exc,
                "contribution_reference",
                None,
            )

            return Response(
                {
                    "detail": str(exc),
                    "status": (
                        "VERIFYING"
                        if exc.ambiguous
                        else "FAILED"
                    ),
                    "contribution_reference": (
                        contribution_reference
                    ),
                    "message": (
                        "The payment request may have reached "
                        "Safaricom. Check its status before trying again."
                        if exc.ambiguous
                        else "The payment request could not be initiated."
                    ),
                },
                status=(
                    status.HTTP_202_ACCEPTED
                    if exc.ambiguous
                    else status.HTTP_502_BAD_GATEWAY
                ),
            )

        return Response(
            {
                "message": (
                    "STK Push initiated. Complete the payment "
                    "on your phone. This is not yet confirmation "
                    "that the contribution has been received."
                ),
                "contribution": {
                    "reference": str(contribution.reference),
                    "amount": str(contribution.amount),
                    "status": contribution.status,
                    "phone_number": contribution.phone_number,
                    "account_reference": (
                        contribution.account_reference
                    ),
                    "checkout_request_id": (
                        contribution.checkout_request_id
                    ),
                },
            },
            status=status.HTTP_201_CREATED,
        )


class MpesaCallbackView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, callback_token):
        expected_token = getattr(
            settings,
            "MPESA_CALLBACK_TOKEN",
            "",
        )

        if not expected_token:
            return Response(
                {"detail": "Callback authentication is not configured."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        if not secrets.compare_digest(
            str(callback_token),
            str(expected_token),
        ):
            return Response(
                {"detail": "Invalid callback token."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not isinstance(request.data, dict):
            return Response(
                {"detail": "Invalid callback payload."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            process_mpesa_callback(request.data)

        except Exception:
            # Do not expose internal errors to Safaricom.
            # The callback log is created by the service before
            # transaction verification is attempted.
            return Response(
                {
                    "ResultCode": 0,
                    "ResultDesc": "Callback received",
                },
                status=status.HTTP_200_OK,
            )

        return Response(
            {
                "ResultCode": 0,
                "ResultDesc": "Callback received",
            },
            status=status.HTTP_200_OK,
        )
