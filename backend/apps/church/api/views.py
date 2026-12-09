
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.church.models import (
    Department,
    DepartmentUnit,
    DepartmentLeadershipAppointment,
)

from .permissions import CanManageDepartments
from .serializers import (
    DepartmentSerializer,
    DepartmentUnitSerializer,
    DepartmentLeadershipAppointmentSerializer,
)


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


class DepartmentAppointmentDetailView(
    generics.RetrieveAPIView
):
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
            update_fields=[
                "is_active",
                "ends_on",
                "updated_at",
            ]
        )

        return Response(
            {
                "detail": "Department appointment ended successfully.",
                "appointment_id": appointment.pk,
                "ended_on": today,
            },
            status=status.HTTP_200_OK,
        )
