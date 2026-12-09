
from rest_framework.permissions import BasePermission

from apps.accounts.api.leadership_permissions import CanManageLeadership


class CanManageDepartments(CanManageLeadership):
    message = (
        "Only an authorised Overall Head Elder or administrator "
        "can manage departments and their leadership appointments."
    )
