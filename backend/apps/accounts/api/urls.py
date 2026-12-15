from django.urls import path

from .leadership_views import (
    LeadershipAppointmentListCreateView,
    LeadershipAppointmentDetailView,
    EndLeadershipAppointmentView,
)
from .review_views import (
    ApplicationReviewQueueView,
    MarkApplicationUnderReviewView,
    ApproveApplicationView,
    DeclineApplicationView,
)
from .views import (
    ChangePasswordView,
    CurrentAccountView,
    LoginView,
    LogoutView,
    MyAffiliationApplicationDetailView,
    MyAffiliationApplicationListCreateView,
    PublicCampusListView,
    PublicYearGroupListView,
    RegisterView,
    WithdrawApplicationView,
)
from .audit_views import (
    AffiliationAuditHistoryView,
    LeadershipAuditHistoryView,
)
from .member_directory_views import MemberDirectoryView


urlpatterns = [
    # Public information
    path(
        "public/campuses/",
        PublicCampusListView.as_view(),
        name="public-campuses",
    ),
    path(
        "public/year-groups/",
        PublicYearGroupListView.as_view(),
        name="public-year-groups",
    ),

    # Authentication and account
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/me/", CurrentAccountView.as_view(), name="current-account"),
    path(
        "auth/change-password/",
        ChangePasswordView.as_view(),
        name="change-password",
    ),

    # Member directory
    path(
        "members/directory/",
        MemberDirectoryView.as_view(),
        name="member-directory",
    ),

    # Member applications
    path(
        "membership/applications/",
        MyAffiliationApplicationListCreateView.as_view(),
        name="my-applications",
    ),
    path(
        "membership/applications/<int:application_id>/",
        MyAffiliationApplicationDetailView.as_view(),
        name="application-detail",
    ),
    path(
        "membership/applications/<int:application_id>/withdraw/",
        WithdrawApplicationView.as_view(),
        name="withdraw-application",
    ),

    # Leadership application review
    path(
        "leadership/review/applications/",
        ApplicationReviewQueueView.as_view(),
        name="application-review-queue",
    ),
    path(
        "leadership/review/applications/<int:application_id>/approve/",
        ApproveApplicationView.as_view(),
        name="approve-application",
    ),
    path(
        "leadership/review/applications/<int:application_id>/decline/",
        DeclineApplicationView.as_view(),
        name="decline-application",
    ),
    path(
        "leadership/review/applications/<int:application_id>/under-review/",
        MarkApplicationUnderReviewView.as_view(),
        name="mark-application-under-review",
    ),

    # Leadership appointment management
    path(
        "leadership/appointments/",
        LeadershipAppointmentListCreateView.as_view(),
        name="leadership-appointments",
    ),
    path(
        "leadership/appointments/<int:appointment_id>/",
        LeadershipAppointmentDetailView.as_view(),
        name="leadership-appointment-detail",
    ),
    path(
        "leadership/appointments/<int:appointment_id>/end/",
        EndLeadershipAppointmentView.as_view(),
        name="end-leadership-appointment",
    ),

    # Immutable audit history
    path(
        "leadership/review/history/",
        AffiliationAuditHistoryView.as_view(),
        name="affiliation-audit-history",
    ),
    path(
        "leadership/appointments/history/",
        LeadershipAuditHistoryView.as_view(),
        name="leadership-appointment-audit-history",
    ),
]