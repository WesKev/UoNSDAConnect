
import re
import uuid
from datetime import datetime
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from .daraja import (
    DarajaError,
    initiate_stk_push,
    query_stk_push,
)
from .models import (
    Contribution,
    ContributionReceipt,
    LedgerEntry,
    MpesaCallbackLog,
)
from .services import create_ledger_entry, record_finance_audit


def normalize_kenyan_phone(value):
    """
    Convert common Kenyan mobile formats to 254XXXXXXXXX.
    """
    phone = re.sub(r"[\s\-()]", "", str(value))

    if phone.startswith("+"):
        phone = phone[1:]

    if phone.startswith("0") and len(phone) == 10:
        phone = "254" + phone[1:]

    if phone.startswith("254") and len(phone) == 12:
        if phone[3] in ("1", "7"):
            return phone

    raise ValidationError(
        "Enter a valid Kenyan mobile number, e.g. 0712345678 "
        "or 254712345678."
    )


def build_account_reference(*, contributor, account, category, supplied=""):
    if supplied:
        reference = supplied.strip()
    else:
        surname = (
            contributor.last_name
            if contributor and contributor.last_name
            else "MEMBER"
        )

        campus_code = "OVERALL"

        if account.campus_id:
            campus_code = account.campus.code

        elif account.department_unit_id:
            campus_code = (
                account.department_unit.campus.code
                if account.department_unit.campus_id
                else "OVERALL"
            )

        reference = f"{surname}_{campus_code}_{category}"

    reference = re.sub(r"[^A-Za-z0-9_-]", "", reference)

    if not reference:
        reference = "UONSDA"

    return reference[:30]


def initiate_contribution(
    *,
    contributor,
    account,
    category,
    amount,
    phone_number,
    custom_category="",
    account_reference="",
    description="",
):
    if not account.is_active:
        raise ValidationError("This financial account is inactive.")

    amount = Decimal(str(amount))

    if amount <= 0 or amount != amount.quantize(Decimal("1")):
        raise ValidationError(
            "The contribution must be a positive whole KSh amount."
        )

    phone_number = normalize_kenyan_phone(phone_number)

    reference = build_account_reference(
        contributor=contributor,
        account=account,
        category=category,
        supplied=account_reference,
    )

    contribution = Contribution(
        contributor=contributor,
        account=account,
        category=category,
        custom_category=custom_category,
        amount=amount,
        payment_method=Contribution.PaymentMethod.MPESA,
        status=Contribution.Status.PENDING,
        phone_number=phone_number,
        account_reference=reference,
        description=description,
    )

    contribution.full_clean()
    contribution.save()

    record_finance_audit(
        actor=contributor,
        action="MPESA_CONTRIBUTION_CREATED",
        object_type="Contribution",
        object_reference=contribution.reference,
        details={
            "amount": str(amount),
            "account": account.code,
        },
    )

    try:
        response = initiate_stk_push(
            phone_number=phone_number,
            amount=amount,
            account_reference=reference,
            description=(
                custom_category
                if category == Contribution.Category.CUSTOM
                else contribution.get_category_display()
            ),
        )

    except DarajaError as exc:
        # A network timeout can happen after Safaricom has received
        # the request. Do not mark that ambiguous attempt as failed.
        contribution.status = (
            Contribution.Status.VERIFYING
            if exc.ambiguous
            else Contribution.Status.FAILED
        )
        contribution.save(
            update_fields=["status", "updated_at"]
        )

        record_finance_audit(
            actor=contributor,
            action="MPESA_STK_INITIATION_ERROR",
            object_type="Contribution",
            object_reference=contribution.reference,
            details={
                "error": str(exc),
                "ambiguous": exc.ambiguous,
            },
        )

        raise

    contribution.checkout_request_id = response["CheckoutRequestID"]
    contribution.merchant_request_id = response.get(
        "MerchantRequestID",
        "",
    )
    contribution.status = Contribution.Status.VERIFYING

    contribution.save(
        update_fields=[
            "checkout_request_id",
            "merchant_request_id",
            "status",
            "updated_at",
        ]
    )

    record_finance_audit(
        actor=contributor,
        action="MPESA_STK_PUSH_INITIATED",
        object_type="Contribution",
        object_reference=contribution.reference,
        details={
            "checkout_request_id": contribution.checkout_request_id,
            "merchant_request_id": contribution.merchant_request_id,
        },
    )

    return contribution


def _callback_metadata(callback):
    body = (
        callback.get("Body", {})
        .get("stkCallback", {})
    )

    metadata = {}

    for item in (
        body.get("CallbackMetadata", {}).get("Item", [])
    ):
        name = item.get("Name")

        if name:
            metadata[name] = item.get("Value")

    return body, metadata


def _transaction_datetime(value):
    if not value:
        return timezone.now()

    try:
        parsed = datetime.strptime(
            str(value),
            "%Y%m%d%H%M%S",
        )
    except ValueError as exc:
        raise ValidationError(
            "Safaricom supplied an invalid transaction date."
        ) from exc

    return timezone.make_aware(
        parsed,
        timezone.get_current_timezone(),
    )


def _mark_contribution_failed(contribution, reason):
    with transaction.atomic():
        locked = Contribution.objects.select_for_update().get(
            pk=contribution.pk
        )

        # Never overwrite a completed payment or a cancellation.
        if locked.status in {
            Contribution.Status.PAID,
            Contribution.Status.CANCELLED,
        }:
            return locked

        locked.status = Contribution.Status.FAILED
        locked.save(update_fields=["status", "updated_at"])

        record_finance_audit(
            actor=None,
            action="MPESA_CONTRIBUTION_FAILED",
            object_type="Contribution",
            object_reference=locked.reference,
            details={"reason": str(reason)},
        )

        return locked


def confirm_verified_contribution(
    *,
    contribution,
    callback_metadata,
):
    amount = callback_metadata.get("Amount")
    receipt_number = callback_metadata.get("MpesaReceiptNumber")
    phone_number = callback_metadata.get("PhoneNumber")
    transaction_date = callback_metadata.get("TransactionDate")

    if amount is None or not receipt_number or phone_number is None:
        raise ValidationError(
            "The successful callback is missing required payment details."
        )

    if Decimal(str(amount)) != contribution.amount:
        raise ValidationError(
            "The callback amount does not match the contribution."
        )

    normalized_phone = normalize_kenyan_phone(phone_number)

    if normalized_phone != contribution.phone_number:
        raise ValidationError(
            "The callback phone number does not match the contribution."
        )

    occurred_at = _transaction_datetime(transaction_date)

    with transaction.atomic():
        locked = Contribution.objects.select_for_update().get(
            pk=contribution.pk
        )

        if locked.status == Contribution.Status.PAID:
            return locked

        if locked.status == Contribution.Status.CANCELLED:
            raise ValidationError(
                "A cancelled contribution cannot be confirmed."
            )

        duplicate_receipt = Contribution.objects.filter(
            mpesa_receipt_number=receipt_number,
        ).exclude(pk=locked.pk).exists()

        if duplicate_receipt:
            raise ValidationError(
                "This M-Pesa receipt has already been used."
            )

        locked.mpesa_receipt_number = receipt_number
        locked.mpesa_transaction_date = occurred_at
        locked.paid_at = timezone.now()
        locked.status = Contribution.Status.PAID

        locked.save(
            update_fields=[
                "mpesa_receipt_number",
                "mpesa_transaction_date",
                "paid_at",
                "status",
                "updated_at",
            ]
        )

        create_ledger_entry(
            account=locked.account,
            entry_type=LedgerEntry.EntryType.MONEY_IN,
            source_type=LedgerEntry.SourceType.CONTRIBUTION,
            source_reference=str(locked.reference),
            amount=locked.amount,
            description=(
                f"M-Pesa contribution: "
                f"{locked.get_category_display()}"
            ),
            contributor=locked.contributor,
            created_by=None,
            occurred_at=occurred_at,
        )

        ContributionReceipt.objects.get_or_create(
            contribution=locked,
            defaults={
                "receipt_number": (
                    f"UONSDA-{timezone.localdate():%Y%m%d}-"
                    f"{uuid.uuid4().hex[:8].upper()}"
                )
            },
        )

        record_finance_audit(
            actor=None,
            action="MPESA_CONTRIBUTION_CONFIRMED",
            object_type="Contribution",
            object_reference=locked.reference,
            details={
                "receipt": receipt_number,
                "amount": str(locked.amount),
            },
        )

        return locked


def verify_contribution(contribution):
    """
    Query Safaricom and reconcile a successful callback.

    A successful STK initiation alone never confirms payment.
    """
    if contribution.status in {
        Contribution.Status.PAID,
        Contribution.Status.CANCELLED,
    }:
        return contribution

    if not contribution.checkout_request_id:
        raise ValidationError(
            "This contribution has no Daraja CheckoutRequestID."
        )

    if not contribution.callback_payload:
        raise ValidationError(
            "No Safaricom callback has been received for this contribution."
        )

    callback_body, metadata = _callback_metadata(
        contribution.callback_payload
    )

    if str(callback_body.get("ResultCode")) != "0":
        return _mark_contribution_failed(
            contribution,
            callback_body.get(
                "ResultDesc",
                "Safaricom reported an unsuccessful payment.",
            ),
        )

    try:
        query_response = query_stk_push(
            checkout_request_id=contribution.checkout_request_id,
        )
    except DarajaError as exc:
        record_finance_audit(
            actor=None,
            action="MPESA_VERIFICATION_UNAVAILABLE",
            object_type="Contribution",
            object_reference=contribution.reference,
            details={"error": str(exc)},
        )
        return contribution

    if str(query_response.get("ResponseCode")) != "0":
        raise DarajaError(
            query_response.get(
                "errorMessage",
                "Daraja could not accept the verification query.",
            ),
            ambiguous=True,
        )

    result_code = query_response.get("ResultCode")

    if result_code is None:
        # Query accepted but final result is not yet available.
        return contribution

    if str(result_code) != "0":
        return _mark_contribution_failed(
            contribution,
            query_response.get(
                "ResultDesc",
                "Safaricom verification reported an unsuccessful payment.",
            ),
        )

    return confirm_verified_contribution(
        contribution=contribution,
        callback_metadata=metadata,
    )



def process_mpesa_callback(payload):
    try:
        callback_body, _ = _callback_metadata(payload)
    except (AttributeError, TypeError):
        callback_body = {}

    checkout_request_id = (
        callback_body.get("CheckoutRequestID", "")
        if isinstance(callback_body, dict)
        else ""
    )

    contribution = Contribution.objects.filter(
        checkout_request_id=checkout_request_id,
    ).first()

    callback_log = MpesaCallbackLog.objects.create(
        contribution=contribution,
        checkout_request_id=checkout_request_id,
        payload=payload,
    )

    try:
        if not isinstance(callback_body, dict) or not callback_body:
            raise ValidationError(
                "Invalid or incomplete M-Pesa callback structure."
            )

        if not contribution:
            return None

        contribution.callback_payload = payload

        if contribution.status not in {
            Contribution.Status.PAID,
            Contribution.Status.CANCELLED,
        }:
            contribution.status = Contribution.Status.VERIFYING

        contribution.save(
            update_fields=[
                "callback_payload",
                "status",
                "updated_at",
            ]
        )

        record_finance_audit(
            actor=None,
            action="MPESA_CALLBACK_RECEIVED",
            object_type="Contribution",
            object_reference=contribution.reference,
            details={
                "checkout_request_id": checkout_request_id,
                "callback_result_code": callback_body.get("ResultCode"),
            },
        )

        if str(callback_body.get("ResultCode")) != "0":
            return _mark_contribution_failed(
                contribution,
                callback_body.get(
                    "ResultDesc",
                    "Safaricom reported an unsuccessful payment.",
                ),
            )

        return verify_contribution(contribution)

    except Exception as exc:
        callback_log.processing_error = (
            f"{type(exc).__name__}: {exc}"
        )
        callback_log.save(update_fields=["processing_error"])
        raise
