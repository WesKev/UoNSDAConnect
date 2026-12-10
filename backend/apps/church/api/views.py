from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.church.models import (
    YearGroup,
    YearGroupLeadershipAppointment,
    YearGroupManagementGrant,
    Department,
    DepartmentUnit,
    DepartmentLeadershipAppointment,
)

from .permissions import (
    CanManageDepartments,
    CanManageYearGroups,
    CanManageYearGroupGrants,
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

        include_inactive = (
            self.request.query_params.get("include_inactive") == "true"
        )

        if not include_inactive:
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
            "year_group",
            "user",
            "appointed_by",
            "campus",
        )

        year_group_id = self.request.query_params.get("year_group")
        campus_id = self.request.query_params.get("campus")
        scope = self.request.query_params.get("scope")
        role = self.request.query_params.get("role")
        active = self.request.query_params.get("active")

        if year_group_id:
            queryset = queryset.filter(year_group_id=year_group_id)

        if campus_id:
            queryset = queryset.filter(campus_id=campus_id)

        if scope:
            queryset = queryset.filter(scope=scope)

        if role:
            queryset = queryset.filter(role=role)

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
        "year_group",
        "user",
        "appointed_by",
        "campus",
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
            },
            status=status.HTTP_200_OK,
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
            "user",
            "granted_by",
        ).order_by("-created_at")


class YearGroupManagementGrantDetailView(generics.RetrieveAPIView):
    queryset = YearGroupManagementGrant.objects.select_related(
        "user",
        "granted_by",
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
            },
            status=status.HTTP_200_OK,
        )


# =============================================================
# DEPARTMENTS — EXISTING IMPLEMENTATION PRESERVED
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


class DepartmentUnitListCreateView(generics.ListCreateAPIView):
    serializer_class = DepartmentUnitSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = DepartmentUnit.objects.select_related(
            "department",
            "campus",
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
        "department",
        "campus",
    )
    serializer_class = DepartmentUnitSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "put", "head", "options"]

    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT"):
            return [CanManageDepartments()]

        return super().get_permissions()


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

        department_unit_id = self.request.query_params.get(
            "department_unit"
        )
        department_id = self.request.query_params.get("department")
        campus_id = self.request.query_params.get("campus")
        role = self.request.query_params.get("role")
        active = self.request.query_params.get("active")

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

        return queryset

    def get_permissions(self):
        if self.request.method == "POST":
            return [CanManageDepartments()]

        return super().get_permissions()


class DepartmentAppointmentDetailView(generics.RetrieveAPIView):
    queryset = DepartmentLeadershipAppointment.objects.select_related(
        "user",
        "appointed_by",
        "department_unit__department",
        "department_unit__campus",
    )
    serializer_class = DepartmentLeadershipAppointmentSerializer
    permission_classes = [IsAuthenticated]


class EndDepartmentAppointmentView(APIView):
    permission_classes = [CanManageDepartments]

    @transaction.atomic
    def post(self, request, appointment_id):
        appointment = (
            DepartmentLeadershipAppointment.objects
            .select_for_update()
            .filter(pk=appointment_id)
            .first()
        )

        if not appointment:
            return Response(
                {"detail": "Department appointment not found."},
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
                "detail": "Department appointment ended successfully.",
                "appointment_id": appointment.pk,
                "ended_on": today,
            },
            status=status.HTTP_200_OK,
        )