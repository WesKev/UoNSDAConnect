from django.apps import AppConfig


class AccountsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.accounts"
    label = "accounts"
    verbose_name = "User Accounts"

    def ready(self):
        from . import leadership_models  # noqa: F401
        from . import audit_models  # noqa: F401