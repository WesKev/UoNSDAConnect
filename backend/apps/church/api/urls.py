
from django.urls import path

from .views import (
    DepartmentListCreateView,
    DepartmentDetailView,
    DepartmentUnitListCreateView,
    DepartmentUnitDetailView,
    DepartmentAppointmentListCreateView,
    DepartmentAppointmentDetailView,
    EndDepartmentAppointmentView,
)


urlpatterns = [
    path(
        "departments/",
        DepartmentListCreateView.as_view(),
        name="department-list",
    ),
    path(
        "departments/<int:pk>/",
        DepartmentDetailView.as_view(),
        name="department-detail",
    ),
    path(
        "department-units/",
        DepartmentUnitListCreateView.as_view(),
        name="department-unit-list",
    ),
    path(
        "department-units/<int:pk>/",
        DepartmentUnitDetailView.as_view(),
        name="department-unit-detail",
    ),
    path(
        "department-appointments/",
        DepartmentAppointmentListCreateView.as_view(),
        name="department-appointment-list",
    ),
    path(
        "department-appointments/<int:pk>/",
        DepartmentAppointmentDetailView.as_view(),
        name="department-appointment-detail",
    ),
    path(
        "department-appointments/<int:appointment_id>/end/",
        EndDepartmentAppointmentView.as_view(),
        name="end-department-appointment",
    ),
]
