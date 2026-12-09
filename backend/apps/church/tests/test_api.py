
from datetime import timedelta

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.models import (
    Campus,
    Department,
    DepartmentUnit,
    DepartmentLeadershipAppointment,
)


class DepartmentAPITests(APITestCase):
    def setUp(self):
        self.today = timezone.localdate()

        self.admin = User.objects.create_user(
            email="admin@example.com",
            phone="+254700000001",
            password="TestPassword123!",
            first_name="System",
            last_name="Admin",
            is_staff=True,
        )

        self.member = User.objects.create_user(
            email="member@example.com",
            phone="+254700000002",
            password="TestPassword123!",
            first_name="Test",
            last_name="Member",
        )

        self.overall_head_elder = User.objects.create_user(
            email="elder@example.com",
            phone="+254700000007",
            password="TestPassword123!",
            first_name="Overall",
            last_name="Head Elder",
        )

        self.campus = Campus.objects.create(
            name="Test Campus",
            code="TEST",
        )

        self.department = Department.objects.create(
            name="Music Department",
            description="Coordinates church music activities.",
        )

        self.overall_unit = DepartmentUnit.objects.create(
            department=self.department,
            scope=DepartmentUnit.Scope.OVERALL,
        )

        self.campus_unit = DepartmentUnit.objects.create(
            department=self.department,
            scope=DepartmentUnit.Scope.CAMPUS,
            campus=self.campus,
        )

        self.departments_url = "/api/v1/church/departments/"
        self.units_url = "/api/v1/church/department-units/"
        self.appointments_url = (
            "/api/v1/church/department-appointments/"
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    # ---------------------------------------------------------
    # Department endpoints
    # ---------------------------------------------------------

    def test_authenticated_user_can_list_departments(self):
        self.authenticate(self.member)

        response = self.client.get(self.departments_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        departments = response.data["results"]
        department_ids = [item["id"] for item in departments]

        self.assertIn(self.department.pk, department_ids)

    def test_anonymous_user_cannot_list_departments(self):
        response = self.client.get(self.departments_url)

        self.assertEqual(
            response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_ordinary_member_cannot_create_department(self):
        self.authenticate(self.member)

        response = self.client.post(
            self.departments_url,
            {
                "name": "Health Department",
                "description": "Health activities.",
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.assertFalse(
            Department.objects.filter(
                name="Health Department"
            ).exists()
        )

    def test_administrator_can_create_department(self):
        self.authenticate(self.admin)

        response = self.client.post(
            self.departments_url,
            {
                "name": "Health Department",
                "description": "Health activities.",
                "display_order": 2,
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
        )

        self.assertTrue(
            Department.objects.filter(
                name="Health Department"
            ).exists()
        )

    def test_overall_head_elder_can_create_department(self):
        LeadershipAppointment.objects.create(
            user=self.overall_head_elder,
            role=LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
            scope=LeadershipAppointment.Scope.OVERALL,
            starts_on=self.today,
            is_active=True,
        )

        self.authenticate(self.overall_head_elder)

        response = self.client.post(
            self.departments_url,
            {
                "name": "Health Department",
                "description": "Health activities.",
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
        )

        self.assertTrue(
            Department.objects.filter(
                name="Health Department"
            ).exists()
        )

    def test_expired_overall_head_elder_cannot_manage_departments(self):
        LeadershipAppointment.objects.create(
            user=self.overall_head_elder,
            role=LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
            scope=LeadershipAppointment.Scope.OVERALL,
            starts_on=self.today - timedelta(days=2),
            ends_on=self.today - timedelta(days=1),
            is_active=True,
        )

        self.authenticate(self.overall_head_elder)

        response = self.client.post(
            self.departments_url,
            {
                "name": "Health Department",
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    # ---------------------------------------------------------
    # Department unit endpoints
    # ---------------------------------------------------------

    def test_authenticated_user_can_list_department_units(self):
        self.authenticate(self.member)

        response = self.client.get(
            self.units_url,
            {"department": self.department.pk},
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        units = response.data["results"]

        self.assertEqual(len(units), 2)

    def test_department_units_can_be_filtered_by_scope(self):
        self.authenticate(self.member)

        response = self.client.get(
            self.units_url,
            {
                "department": self.department.pk,
                "scope": DepartmentUnit.Scope.OVERALL,
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        units = response.data["results"]

        self.assertEqual(len(units), 1)
        self.assertEqual(units[0]["scope"], "OVERALL")

    def test_administrator_can_create_campus_department_unit(self):
        self.authenticate(self.admin)

        other_department = Department.objects.create(
            name="Health Department",
        )

        response = self.client.post(
            self.units_url,
            {
                "department": other_department.pk,
                "scope": "CAMPUS",
                "campus": self.campus.pk,
                "description": "Campus health activities.",
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
        )

        self.assertTrue(
            DepartmentUnit.objects.filter(
                department=other_department,
                scope="CAMPUS",
                campus=self.campus,
            ).exists()
        )

    def test_overall_unit_cannot_have_a_campus(self):
        self.authenticate(self.admin)

        other_department = Department.objects.create(
            name="Health Department",
        )

        response = self.client.post(
            self.units_url,
            {
                "department": other_department.pk,
                "scope": "OVERALL",
                "campus": self.campus.pk,
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_campus_unit_requires_a_campus(self):
        self.authenticate(self.admin)

        other_department = Department.objects.create(
            name="Health Department",
        )

        response = self.client.post(
            self.units_url,
            {
                "department": other_department.pk,
                "scope": "CAMPUS",
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    # ---------------------------------------------------------
    # Department leadership appointments
    # ---------------------------------------------------------

    def test_ordinary_member_cannot_appoint_department_leader(self):
        self.authenticate(self.member)

        response = self.client.post(
            self.appointments_url,
            {
                "department_unit": self.overall_unit.pk,
                "user": self.member.pk,
                "role": "HEAD",
                "starts_on": self.today.isoformat(),
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_administrator_can_appoint_department_head(self):
        self.authenticate(self.admin)

        response = self.client.post(
            self.appointments_url,
            {
                "department_unit": self.overall_unit.pk,
                "user": self.member.pk,
                "role": "HEAD",
                "starts_on": self.today.isoformat(),
                "notes": "Initial appointment.",
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
        )

        appointment = DepartmentLeadershipAppointment.objects.get(
            department_unit=self.overall_unit,
            user=self.member,
            role="HEAD",
        )

        self.assertEqual(appointment.appointed_by, self.admin)
        self.assertTrue(appointment.is_active)

    def test_multiple_assistant_heads_are_allowed(self):
        self.authenticate(self.admin)

        first_assistant = User.objects.create_user(
            email="assistant1@example.com",
            phone="+254700000003",
            password="TestPassword123!",
            first_name="First",
            last_name="Assistant",
        )

        second_assistant = User.objects.create_user(
            email="assistant2@example.com",
            phone="+254700000004",
            password="TestPassword123!",
            first_name="Second",
            last_name="Assistant",
        )

        for user in (first_assistant, second_assistant):
            response = self.client.post(
                self.appointments_url,
                {
                    "department_unit": self.overall_unit.pk,
                    "user": user.pk,
                    "role": "ASSISTANT",
                    "starts_on": self.today.isoformat(),
                },
            )

            self.assertEqual(
                response.status_code,
                status.HTTP_201_CREATED,
            )

        self.assertEqual(
            DepartmentLeadershipAppointment.objects.filter(
                department_unit=self.overall_unit,
                role="ASSISTANT",
                is_active=True,
            ).count(),
            2,
        )

    def test_only_one_active_head_is_allowed_per_unit(self):
        self.authenticate(self.admin)

        DepartmentLeadershipAppointment.objects.create(
            department_unit=self.overall_unit,
            user=self.member,
            role="HEAD",
            appointed_by=self.admin,
            starts_on=self.today,
        )

        another_user = User.objects.create_user(
            email="another@example.com",
            phone="+254700000005",
            password="TestPassword123!",
        )

        response = self.client.post(
            self.appointments_url,
            {
                "department_unit": self.overall_unit.pk,
                "user": another_user.pk,
                "role": "HEAD",
                "starts_on": self.today.isoformat(),
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_inactive_user_cannot_receive_appointment(self):
        self.authenticate(self.admin)

        inactive_user = User.objects.create_user(
            email="inactive@example.com",
            phone="+254700000006",
            password="TestPassword123!",
            is_active=False,
        )

        response = self.client.post(
            self.appointments_url,
            {
                "department_unit": self.overall_unit.pk,
                "user": inactive_user.pk,
                "role": "HEAD",
                "starts_on": self.today.isoformat(),
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_appointment_end_preserves_history(self):
        self.authenticate(self.admin)

        appointment = DepartmentLeadershipAppointment.objects.create(
            department_unit=self.overall_unit,
            user=self.member,
            role="HEAD",
            appointed_by=self.admin,
            starts_on=self.today,
        )

        response = self.client.post(
            f"{self.appointments_url}{appointment.pk}/end/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
        )

        appointment.refresh_from_db()

        self.assertFalse(appointment.is_active)
        self.assertEqual(appointment.ends_on, self.today)

        self.assertTrue(
            DepartmentLeadershipAppointment.objects.filter(
                pk=appointment.pk
            ).exists()
        )

    def test_ordinary_member_cannot_end_appointment(self):
        appointment = DepartmentLeadershipAppointment.objects.create(
            department_unit=self.overall_unit,
            user=self.member,
            role="HEAD",
            starts_on=self.today,
        )

        self.authenticate(self.member)

        response = self.client.post(
            f"{self.appointments_url}{appointment.pk}/end/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

        appointment.refresh_from_db()
        self.assertTrue(appointment.is_active)

    def test_ending_nonexistent_appointment_returns_404(self):
        self.authenticate(self.admin)

        response = self.client.post(
            f"{self.appointments_url}99999/end/"
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
        )
