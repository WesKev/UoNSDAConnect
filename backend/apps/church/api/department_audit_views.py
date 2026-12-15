from django.db.models import Q
from django.utils.dateparse import parse_date
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.department_audit_models import DepartmentLeadershipAuditEvent
from .permissions import (
    active_church_leadership,
    is_overall_head_elder,
    is_overall_church_clerk,
)


class DepartmentLeadershipAuditListView(APIView):
    permission_classes = [IsAuthenticated]

    def get_queryset(self, user):
        queryset = (
            DepartmentLeadershipAuditEvent.objects
            .select_related(
                "actor",
                "appointment",
                "appointment__user",
                "appointment__department_unit",
                "appointment__department_unit__department",
                "appointment__department_unit__campus",
            )
        )

        if user.is_staff or user.is_superuser:
            return queryset

        if is_overall_head_elder(user) or is_overall_church_clerk(user):
            return queryset

        today = __import__("django.utils.timezone", fromlist=["localdate"]).localdate()

        campus_ids = active_church_leadership(user).filter(
            role=LeadershipAppointment.Role.CAMPUS_CLERK,
            scope=LeadershipAppointment.Scope.CAMPUS,
            campus__isnull=False,
        ).values_list("campus_id", flat=True).distinct()

        if not campus_ids:
            return queryset.none()

        return queryset.filter(
            appointment__department_unit__scope="CAMPUS",
            appointment__department_unit__campus_id__in=campus_ids,
        )

    def get(self, request):
        user = request.user

        is_authorised = (
            user.is_staff
            or user.is_superuser
            or is_overall_head_elder(user)
            or is_overall_church_clerk(user)
            or active_church_leadership(user).filter(
                role=LeadershipAppointment.Role.CAMPUS_CLERK,
                scope=LeadershipAppointment.Scope.CAMPUS,
                campus__isnull=False,
            ).exists()
        )

        if not is_authorised:
            return Response(
                {"detail": "You are not authorised to view this audit register."},
                status=403,
            )

        queryset = self.get_queryset(user)

        # Filters
        action = request.query_params.get("action")
        if action:
            queryset = queryset.filter(action=action.upper())

        spiritual_year = request.query_params.get("spiritual_year")
        if spiritual_year:
            queryset = queryset.filter(
                appointment__spiritual_year=spiritual_year
            )

        department_id = request.query_params.get("department")
        if department_id:
            queryset = queryset.filter(
                appointment__department_unit__department_id=department_id
            )

        campus_id = request.query_params.get("campus")
        if campus_id:
            queryset = queryset.filter(
                appointment__department_unit__campus_id=campus_id
            )

        appointment_id = request.query_params.get("appointment")
        if appointment_id:
            queryset = queryset.filter(appointment_id=appointment_id)

        date_from = parse_date(request.query_params.get("date_from", ""))
        if date_from:
            queryset = queryset.filter(created_at__date__gte=date_from)

        date_to = parse_date(request.query_params.get("date_to", ""))
        if date_to:
            queryset = queryset.filter(created_at__date__lte=date_to)

        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(actor__first_name__icontains=search)
                | Q(actor__last_name__icontains=search)
                | Q(actor__email__icontains=search)
                | Q(appointment__user__first_name__icontains=search)
                | Q(appointment__user__last_name__icontains=search)
                | Q(appointment__user__email__icontains=search)
                | Q(appointment__department_unit__department__name__icontains=search)
                | Q(reason__icontains=search)
            )

        results = []

        for event in queryset.order_by("-created_at"):
            appointment = event.appointment
            unit = appointment.department_unit
            department = unit.department
            campus = unit.campus

            results.append({
                "id": event.pk,
                "appointment_id": appointment.pk,
                "action": event.action,
                "action_display": event.get_action_display(),
                "reason": event.reason,
                "actor": {
                    "id": event.actor_id,
                    "name": event.actor.get_full_name(),
                    "email": event.actor.email,
                },
                "appointee": {
                    "id": appointment.user_id,
                    "name": appointment.user.get_full_name(),
                    "email": appointment.user.email,
                },
                "department": {
                    "id": department.pk,
                    "name": department.name,
                },
                "unit": {
                    "id": unit.pk,
                    "scope": unit.scope,
                    "campus_id": campus.pk if campus else None,
                    "campus_name": campus.name if campus else None,
                },
                "role": appointment.role,
                "spiritual_year": appointment.spiritual_year,
                "before_state": event.before_state,
                "after_state": event.after_state,
                "created_at": event.created_at,
            })

        return Response({
            "count": len(results),
            "results": results,
        })