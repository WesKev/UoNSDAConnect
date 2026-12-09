
import base64
import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from django.conf import settings
from django.utils import timezone


class DarajaError(Exception):
    def __init__(self, message, ambiguous=False):
        super().__init__(message)
        self.ambiguous = ambiguous


def _configuration():
    required = {
        "MPESA_CONSUMER_KEY": getattr(settings, "MPESA_CONSUMER_KEY", ""),
        "MPESA_CONSUMER_SECRET": getattr(settings, "MPESA_CONSUMER_SECRET", ""),
        "MPESA_SHORTCODE": getattr(settings, "MPESA_SHORTCODE", ""),
        "MPESA_PASSKEY": getattr(settings, "MPESA_PASSKEY", ""),
        "MPESA_CALLBACK_URL": getattr(settings, "MPESA_CALLBACK_URL", ""),
    }

    missing = [name for name, value in required.items() if not value]

    if missing:
        raise DarajaError(
            "Missing M-Pesa configuration: " + ", ".join(missing)
        )

    return required


def _base_url():
    environment = getattr(settings, "MPESA_ENVIRONMENT", "sandbox")

    if environment == "production":
        return "https://api.safaricom.co.ke"

    return "https://sandbox.safaricom.co.ke"


def _http_request(url, method="GET", payload=None, authorization=None):
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
    }

    if authorization:
        headers["Authorization"] = authorization

    data = None

    if payload is not None:
        data = json.dumps(payload).encode("utf-8")

    request = Request(
        url,
        data=data,
        headers=headers,
        method=method,
    )

    try:
        with urlopen(
            request,
            timeout=getattr(settings, "MPESA_TIMEOUT", 30),
        ) as response:
            result = json.loads(response.read().decode("utf-8"))

    except HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise DarajaError(
            f"Daraja returned HTTP {exc.code}: {body}"
        ) from exc

    except (URLError, TimeoutError, OSError) as exc:
        raise DarajaError(
            f"Could not establish a reliable connection to Daraja: {exc}",
            ambiguous=True,
        ) from exc

    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise DarajaError(
            "Daraja returned an unreadable response.",
            ambiguous=True,
        ) from exc

    if not isinstance(result, dict):
        raise DarajaError(
            "Daraja returned an unexpected response.",
            ambiguous=True,
        )

    return result


def get_access_token():
    config = _configuration()

    credentials = (
        f"{config['MPESA_CONSUMER_KEY']}:"
        f"{config['MPESA_CONSUMER_SECRET']}"
    )

    encoded_credentials = base64.b64encode(
        credentials.encode("utf-8")
    ).decode("utf-8")

    url = (
        f"{_base_url()}/oauth/v1/generate"
        "?grant_type=client_credentials"
    )

    response = _http_request(
        url,
        authorization=f"Basic {encoded_credentials}",
    )

    token = response.get("access_token")

    if not token:
        raise DarajaError(
            "Daraja did not return an access token."
        )

    return token


def _timestamp():
    return timezone.localtime().strftime("%Y%m%d%H%M%S")


def _password(shortcode, passkey, timestamp):
    raw = f"{shortcode}{passkey}{timestamp}"

    return base64.b64encode(
        raw.encode("utf-8")
    ).decode("utf-8")


def initiate_stk_push(
    *,
    phone_number,
    amount,
    account_reference,
    description,
):
    config = _configuration()

    shortcode = config["MPESA_SHORTCODE"]
    timestamp = _timestamp()
    password = _password(
        shortcode,
        config["MPESA_PASSKEY"],
        timestamp,
    )

    payload = {
        "BusinessShortCode": shortcode,
        "Password": password,
        "Timestamp": timestamp,
        "TransactionType": getattr(
            settings,
            "MPESA_TRANSACTION_TYPE",
            "CustomerPayBillOnline",
        ),
        "Amount": int(amount),
        "PartyA": phone_number,
        "PartyB": shortcode,
        "PhoneNumber": phone_number,
        "CallBackURL": config["MPESA_CALLBACK_URL"],
        "AccountReference": account_reference[:12],
        "TransactionDesc": description[:13],
    }

    response = _http_request(
        f"{_base_url()}/mpesa/stkpush/v1/processrequest",
        method="POST",
        payload=payload,
        authorization=f"Bearer {get_access_token()}",
    )

    if str(response.get("ResponseCode")) != "0":
        raise DarajaError(
            response.get(
                "errorMessage",
                response.get(
                    "ResponseDescription",
                    "Safaricom rejected the STK Push request.",
                ),
            )
        )

    if not response.get("CheckoutRequestID"):
        raise DarajaError(
            "Daraja accepted the request but returned no CheckoutRequestID.",
            ambiguous=True,
        )

    return response


def query_stk_push(*, checkout_request_id):
    config = _configuration()

    shortcode = config["MPESA_SHORTCODE"]
    timestamp = _timestamp()

    payload = {
        "BusinessShortCode": shortcode,
        "Password": _password(
            shortcode,
            config["MPESA_PASSKEY"],
            timestamp,
        ),
        "Timestamp": timestamp,
        "CheckoutRequestID": checkout_request_id,
    }

    return _http_request(
        f"{_base_url()}/mpesa/stkpushquery/v1/query",
        method="POST",
        payload=payload,
        authorization=f"Bearer {get_access_token()}",
    )
