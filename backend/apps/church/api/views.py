from django.db import transaction
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.leadership_models import LeadershipAppointment

from apps.church.models import (
    YearGroup,
    YearGroupLeadershipAppointment,
    YearGroupManagementGrant,
    Department,
    DepartmentUnit,
    DepartmentLeadershipAppointment,
)

from apps.church.department_audit_models import (
    DepartmentLeadershipAuditEvent,
)

from apps.church.department_audit_services import (
    department_appointment_snapshot,
    record_department_appointment_event,
)

from .permissions import (
    CanManageDepartments,
    CanManageDepartmentAppointments,
    CanManageYearGroups,
    CanManageYearGroupGrants,
    active_church_leadership,
    is_overall_head_elder,
    is_overall_church_clerk,
)

from .serializers import (
    YearGroupSerializer,
    YearGroupLeadershipAppointmentSerializer,
    YearGroupManagementGrantSerializer,
    DepartmentSerializer,
    DepartmentUnitSerializer,
    DepartmentLeadershipAppointmentSerializer,
)


# =============================================================
# YEAR GROUPS
# =============================================================

class YearGroupListCreateView(generics.ListCreateAPIView):
    serializer_class = YearGroupSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = YearGroup.objects.all().prefetch_related(
            "leadership_appointments"
        )

        if self.request.query_params.get("include_inactive") != "true":
            queryset = queryset.filter(is_active=True)

        return queryset.order_by("display_order", "name")

    def get_permissions(self):
        if self.request.method == "POST":
            return [CanManageYearGroups()]
        return super().get_permissions()


class YearGroupDetailView(generics.RetrieveUpdateAPIView):
    queryset = YearGroup.objects.all().prefetch_related(
        "leadership_appointments"
    )
    serializer_class = YearGroupSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "put", "head", "options"]

    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT"):
            return [CanManageYearGroups()]
        return super().get_permissions()


class YearGroupAppointmentListCreateView(generics.ListCreateAPIView):
    serializer_class = YearGroupLeadershipAppointmentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = YearGroupLeadershipAppointment.objects.select_related(
            "year_group", "user", "appointed_by", "campus"
        )

        for parameter, field in (
            ("year_group", "year_group_id"),
            ("campus", "campus_id"),
            ("scope", "scope"),
            ("role", "role"),
        ):
            value = self.request.query_params.get(parameter)
            if value:
                queryset = queryset.filter(**{field: value})

        active = self.request.query_params.get("active")
        if active in ("true", "false"):
            queryset = queryset.filter(is_active=(active == "true"))

        return queryset.order_by(
            "year_group__display_order",
            "year_group__name",
            "scope",
            "role",
        )

    def get_permissions(self):
        if self.request.method == "POST":
            return [CanManageYearGroups()]
        return super().get_permissions()


class YearGroupAppointmentDetailView(generics.RetrieveAPIView):
    queryset = YearGroupLeadershipAppointment.objects.select_related(
        "year_group", "user", "appointed_by", "campus"
    )
    serializer_class = YearGroupLeadershipAppointmentSerializer
    permission_classes = [IsAuthenticated]


class EndYearGroupAppointmentView(APIView):
    permission_classes = [CanManageYearGroups]

    @transaction.atomic
    def post(self, request, appointment_id):
        appointment = (
            YearGroupLeadershipAppointment.objects
            .select_for_update()
            .filter(pk=appointment_id)
            .first()
        )

        if not appointment:
            return Response(
                {"detail": "Year Group appointment not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not appointment.is_active:
            return Response(
                {"detail": "This appointment has already ended."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        today = timezone.localdate()
        appointment.is_active = False

        if appointment.starts_on <= today:
            if not appointment.ends_on or appointment.ends_on > today:
                appointment.ends_on = today

        appointment.save(
            update_fields=["is_active", "ends_on", "updated_at"]
        )

        return Response(
            {
                "detail": "Year Group appointment ended successfully.",
                "appointment_id": appointment.pk,
                "ended_on": today,
            }
        )


# =============================================================
# YEAR GROUP MANAGEMENT DELEGATION
# =============================================================

class YearGroupManagementGrantListCreateView(
    generics.ListCreateAPIView
):
    serializer_class = YearGroupManagementGrantSerializer
    permission_classes = [CanManageYearGroupGrants]

    def get_queryset(self):
        return YearGroupManagementGrant.objects.select_related(
            "user", "granted_by"
        ).order_by("-created_at")


class YearGroupManagementGrantDetailView(generics.RetrieveAPIView):
    queryset = YearGroupManagementGrant.objects.select_related(
        "user", "granted_by"
    )
    serializer_class = YearGroupManagementGrantSerializer
    permission_classes = [CanManageYearGroupGrants]


class EndYearGroupManagementGrantView(APIView):
    permission_classes = [CanManageYearGroupGrants]

    @transaction.atomic
    def post(self, request, grant_id):
        grant = (
            YearGroupManagementGrant.objects
            .select_for_update()
            .filter(pk=grant_id)
            .first()
        )

        if not grant:
            return Response(
                {"detail": "Management grant not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not grant.is_active:
            return Response(
                {"detail": "This management grant has already ended."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        today = timezone.localdate()
        grant.is_active = False

        if grant.starts_on <= today:
            if not grant.ends_on or grant.ends_on > today:
                grant.ends_on = today

        grant.save(
            update_fields=["is_active", "ends_on", "updated_at"]
        )

        return Response(
            {
                "detail": "Year Group management authority revoked.",
                "grant_id": grant.pk,
                "ended_on": today,
            }
        )


# =============================================================
# DEPARTMENTS
# =============================================================

class DepartmentListCreateView(generics.ListCreateAPIView):
    queryset = Department.objects.prefetch_related(
        "units__campus"
    ).all()
    serializer_class = DepartmentSerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.request.method == "POST":
            return [CanManageDepartments()]
        return super().get_permissions()


class DepartmentDetailView(generics.RetrieveUpdateAPIView):
    queryset = Department.objects.prefetch_related(
        "units__campus"
    ).all()
    serializer_class = DepartmentSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "put", "head", "options"]

    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT"):
            return [CanManageDepartments()]
        return super().get_permissions()


# =============================================================
# DEPARTMENT UNITS
# =============================================================

class DepartmentUnitListCreateView(generics.ListCreateAPIView):
    serializer_class = DepartmentUnitSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = DepartmentUnit.objects.select_related(
            "department", "campus"
        )

        department_id = self.request.query_params.get("department")
        campus_id = self.request.query_params.get("campus")
        scope = self.request.query_params.get("scope")

        if department_id:
            queryset = queryset.filter(department_id=department_id)

        if campus_id:
            queryset = queryset.filter(campus_id=campus_id)

        if scope:
            queryset = queryset.filter(scope=scope)

        return queryset

    def get_permissions(self):
        if self.request.method == "POST":
            return [CanManageDepartments()]
        return super().get_permissions()


class DepartmentUnitDetailView(generics.RetrieveUpdateAPIView):
    queryset = DepartmentUnit.objects.select_related(
        "department", "campus"
    )
    serializer_class = DepartmentUnitSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "put", "head", "options"]

    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT"):
            return [CanManageDepartments()]
        return super().get_permissions()


# =============================================================
# DEPARTMENT LEADERSHIP APPOINTMENTS
# =============================================================

class DepartmentAppointmentListCreateView(
    generics.ListCreateAPIView
):
    serializer_class = DepartmentLeadershipAppointmentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = DepartmentLeadershipAppointment.objects.select_related(
            "user",
            "appointed_by",
            "department_unit__department",
            "department_unit__campus",
        )

        user = self.request.user

        if (
            not user.is_staff
            and not user.is_superuser
            and not is_overall_head_elder(user)
            and not is_overall_church_clerk(user)
        ):
            campus_ids = active_church_leadership(user).filter(
                role=LeadershipAppointment.Role.CAMPUS_CLERK,
                scope=LeadershipAppointment.Scope.CAMPUS,
                campus__isnull=False,
            ).values_list("campus_id", flat=True)

            queryset = queryset.filter(
                department_unit__scope=DepartmentUnit.Scope.CAMPUS,
                department_unit__campus_id__in=campus_ids,
            )

        department_unit_id = self.request.query_params.get(
            "department_unit"
        )
        department_id = self.request.query_params.get("department")
        campus_id = self.request.query_params.get("campus")
        role = self.request.query_params.get("role")
        active = self.request.query_params.get("active")
        spiritual_year = self.request.query_params.get("spiritual_year")

        if department_unit_id:
            queryset = queryset.filter(
                department_unit_id=department_unit_id
            )

        if department_id:
            queryset = queryset.filter(
                department_unit__department_id=department_id
            )

        if campus_id:
            queryset = queryset.filter(
                department_unit__campus_id=campus_id
            )

        if role:
            queryset = queryset.filter(role=role)

        if active in ("true", "false"):
            queryset = queryset.filter(
                is_active=(active == "true")
            )

        if spiritual_year:
            queryset = queryset.filter(
                spiritual_year=spiritual_year
            )

        return queryset.order_by(
            "department_unit__department__display_order",
            "department_unit__department__name",
            "department_unit__scope",
            "department_unit__campus__name",
            "role",
            "user__first_name",
            "user__last_name",
        )

    def get_permissions(self):
        if self.request.method == "POST":
            return [CanManageDepartmentAppointments()]
        return super().get_permissions()


class DepartmentAppointmentDetailView(
    generics.RetrieveUpdateAPIView
):
    serializer_class = DepartmentLeadershipAppointmentSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "put", "head", "options"]

    def get_queryset(self):
        queryset = DepartmentLeadershipAppointment.objects.select_related(
            "user",
            "appointed_by",
            "department_unit__department",
            "department_unit__campus",
        )

        user = self.request.user

        if (
            not user.is_staff
            and not user.is_superuser
            and not is_overall_head_elder(user)
            and not is_overall_church_clerk(user)
        ):
            campus_ids = active_church_leadership(user).filter(
                role=LeadershipAppointment.Role.CAMPUS_CLERK,
                scope=LeadershipAppointment.Scope.CAMPUS,
                campus__isnull=False,
            ).values_list("campus_id", flat=True)

            queryset = queryset.filter(
                department_unit__scope=DepartmentUnit.Scope.CAMPUS,
                department_unit__campus_id__in=campus_ids,
            )

        return queryset

    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT"):
            return [CanManageDepartmentAppointments()]
        return super().get_permissions()


# =============================================================
# END DEPARTMENT LEADERSHIP APPOINTMENT
# =============================================================

class EndDepartmentAppointmentView(APIView):
    permission_classes = [CanManageDepartmentAppointments]

    @transaction.atomic
    def post(self, request, appointment_id):
        reason = request.data.get("reason", "")

        if not isinstance(reason, str) or not reason.strip():
            return Response(
                {
                    "detail": (
                        "A reason is required when ending "
                        "a department appointment."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        appointment = (
            DepartmentLeadershipAppointment.objects
            .select_for_update()
            .select_related(
                "user",
                "department_unit__department",
                "department_unit__campus",
            )
            .filter(pk=appointment_id)
            .first()
        )

        if not appointment:
            return Response(
                {"detail": "Department appointment not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        permission = CanManageDepartmentAppointments()

        if not permission.has_object_permission(
            request, self, appointment
        ):
            return Response(
                {"detail": permission.message},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not appointment.is_active:
            return Response(
                {
                    "detail": (
                        "This department appointment "
                        "has already ended."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        before_state = department_appointment_snapshot(appointment)

        today = timezone.localdate()
        appointment.is_active = False

        if appointment.starts_on <= today:
            if not appointment.ends_on or appointment.ends_on > today:
                appointment.ends_on = today

        appointment.save(
            update_fields=["is_active", "ends_on", "updated_at"]
        )

        after_state = department_appointment_snapshot(appointment)

        record_department_appointment_event(
            appointment=appointment,
            actor=request.user,
            action=DepartmentLeadershipAuditEvent.Action.ENDED,
            reason=reason,
            before_state=before_state,
            after_state=after_state,
        )

        return Response(
            {
                "detail": "Department appointment ended successfully.",
                "appointment_id": appointment.pk,
                "ended_on": today,
            },
            status=status.HTTP_200_OK,
        )