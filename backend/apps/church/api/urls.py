from django.urls import path

from .views import (
    YearGroupListCreateView,
    YearGroupDetailView,
    YearGroupAppointmentListCreateView,
    YearGroupAppointmentDetailView,
    EndYearGroupAppointmentView,
    YearGroupManagementGrantListCreateView,
    YearGroupManagementGrantDetailView,
    EndYearGroupManagementGrantView,
    DepartmentListCreateView,
    DepartmentDetailView,
    DepartmentUnitListCreateView,
    DepartmentUnitDetailView,
    DepartmentAppointmentListCreateView,
    DepartmentAppointmentDetailView,
    EndDepartmentAppointmentView,
)

from .department_audit_views import DepartmentLeadershipAuditListView

from .department_appointment_actions import (
    ReverseDepartmentAppointmentView,
    ReinstateDepartmentAppointmentView,
)

from .department_content_views import (
    DepartmentUnitOverviewView,
    DepartmentProgrammeListCreateView,
    DepartmentProgrammeDetailView,
    DepartmentAnnouncementListCreateView,
    DepartmentAnnouncementDetailView,
    DepartmentSuggestionListCreateView,
    DepartmentSuggestionRespondView,
    DepartmentSuggestionReopenView,
    DepartmentChatListCreateView,
)


urlpatterns = [
    # Year Groups
    path("year-groups/", YearGroupListCreateView.as_view(), name="year-group-list"),
    path("year-groups/<int:pk>/", YearGroupDetailView.as_view(), name="year-group-detail"),

    # Year Group leadership
    path("year-group-appointments/", YearGroupAppointmentListCreateView.as_view(), name="year-group-appointment-list"),
    path("year-group-appointments/<int:pk>/", YearGroupAppointmentDetailView.as_view(), name="year-group-appointment-detail"),
    path("year-group-appointments/<int:appointment_id>/end/", EndYearGroupAppointmentView.as_view(), name="end-year-group-appointment"),

    # Year Group management delegation
    path("year-group-management-grants/", YearGroupManagementGrantListCreateView.as_view(), name="year-group-management-grant-list"),
    path("year-group-management-grants/<int:pk>/", YearGroupManagementGrantDetailView.as_view(), name="year-group-management-grant-detail"),
    path("year-group-management-grants/<int:grant_id>/end/", EndYearGroupManagementGrantView.as_view(), name="end-year-group-management-grant"),

    # Departments
    path("departments/", DepartmentListCreateView.as_view(), name="department-list"),
    path("departments/<int:pk>/", DepartmentDetailView.as_view(), name="department-detail"),
    path("department-units/", DepartmentUnitListCreateView.as_view(), name="department-unit-list"),
    path("department-units/<int:pk>/", DepartmentUnitDetailView.as_view(), name="department-unit-detail"),

    # Department leadership appointments
    path("department-appointments/", DepartmentAppointmentListCreateView.as_view(), name="department-appointment-list"),
    path("department-appointments/<int:pk>/", DepartmentAppointmentDetailView.as_view(), name="department-appointment-detail"),
    path("department-appointments/<int:appointment_id>/end/", EndDepartmentAppointmentView.as_view(), name="end-department-appointment"),
    path("department-appointments/<int:appointment_id>/reverse/", ReverseDepartmentAppointmentView.as_view(), name="reverse-department-appointment"),
    path("department-appointments/<int:appointment_id>/reinstate/", ReinstateDepartmentAppointmentView.as_view(), name="reinstate-department-appointment"),

    # Department appointment audit register
    path("department-appointment-audit/", DepartmentLeadershipAuditListView.as_view(), name="department-appointment-audit"),

    # Department workspace overview
    path("department-units/<int:pk>/overview/", DepartmentUnitOverviewView.as_view(), name="department-unit-overview"),

    # Programmes
    path("department-programmes/", DepartmentProgrammeListCreateView.as_view(), name="department-programme-list"),
    path("department-programmes/<int:pk>/", DepartmentProgrammeDetailView.as_view(), name="department-programme-detail"),

    # Announcements
    path("department-announcements/", DepartmentAnnouncementListCreateView.as_view(), name="department-announcement-list"),
    path("department-announcements/<int:pk>/", DepartmentAnnouncementDetailView.as_view(), name="department-announcement-detail"),

    # Department suggestions
    path("department-suggestions/", DepartmentSuggestionListCreateView.as_view(), name="department-suggestion-list"),
    path("department-suggestions/<int:pk>/respond/", DepartmentSuggestionRespondView.as_view(), name="department-suggestion-respond"),
    path("department-suggestions/<int:pk>/reopen/", DepartmentSuggestionReopenView.as_view(), name="department-suggestion-reopen"),

    # Unit-specific leadership chat
    path("department-chat/", DepartmentChatListCreateView.as_view(), name="department-chat"),
]