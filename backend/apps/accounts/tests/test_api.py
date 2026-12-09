
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import (
    User,
    MemberProfile,
    Affiliation,
    AffiliationApplication,
    YearGroupAssignment,
)
from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.models import Campus, YearGroup


class ApplicationReviewAPITests(APITestCase):
    def setUp(self):
        self.today = timezone.localdate()

        self.main_campus = Campus.objects.create(
            name="Main Campus",
            code="MAIN",
        )

        self.other_campus = Campus.objects.create(
            name="Other Campus",
            code="OTHER",
        )

        self.year_group = YearGroup.objects.create(
            name="Emeralds",
            is_active=True,
        )

        self.other_year_group = YearGroup.objects.create(
            name="Waldenses II",
            is_active=True,
        )

        self.clerk = self.create_user("clerk")
        self.other_clerk = self.create_user("otherclerk")
        self.elder = self.create_user("elder")
        self.overall_head = self.create_user("overallhead")
        self.overall_clerk = self.create_user("overallclerk")
        self.member = self.create_user("member")

        self.applications_url = (
            "/api/v1/leadership/review/applications/"
        )

    # ---------------------------------------------------------
    # Test helpers
    # ---------------------------------------------------------

    def create_user(self, identifier):
        return User.objects.create_user(
            email=f"{identifier}@example.com",
            phone=f"+254700{len(identifier):02d}{sum(map(ord, identifier)):06d}",
            password="TestPassword123!",
            first_name=identifier.capitalize(),
            last_name="Test",
        )

    def create_applicant(self, identifier, gender_category=None):
        user = self.create_user(identifier)

        profile = MemberProfile.objects.create(
            user=user,
            gender_category=(
                gender_category
                or MemberProfile.GenderCategory.SENTINEL
            ),
        )

        return user, profile

    def create_application(
        self,
        identifier,
        affiliation_type,
        church_campus=None,
        study_campus=None,
        previous_campus=None,
        requested_year_group=None,
    ):
        user, profile = self.create_applicant(identifier)

        application = AffiliationApplication.objects.create(
            profile=profile,
            requested_affiliation=affiliation_type,
            status=AffiliationApplication.Status.SUBMITTED,
            church_campus=church_campus,
            study_campus=study_campus,
            previous_campus=previous_campus,
            requested_year_group=requested_year_group,
            submitted_at=timezone.now(),
        )

        return user, profile, application

    def appoint(
        self,
        user,
        role,
        scope,
        campus=None,
    ):
        return LeadershipAppointment.objects.create(
            user=user,
            role=role,
            scope=scope,
            campus=campus,
            starts_on=self.today,
            is_active=True,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def approve_url(self, application):
        return (
            f"{self.applications_url}"
            f"{application.pk}/approve/"
        )

    def decline_url(self, application):
        return (
            f"{self.applications_url}"
            f"{application.pk}/decline/"
        )

    # ---------------------------------------------------------
    # Student application review
    # ---------------------------------------------------------

    def test_campus_clerk_sees_only_student_applications_for_own_campus(
        self,
    ):
        self.appoint(
            self.clerk,
            LeadershipAppointment.Role.CAMPUS_CLERK,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        _, _, main_application = self.create_application(
            "studentmain",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
            requested_year_group=self.year_group,
        )

        _, _, other_application = self.create_application(
            "studentother",
            Affiliation.Type.STUDENT,
            church_campus=self.other_campus,
            study_campus=self.other_campus,
            requested_year_group=self.year_group,
        )

        _, _, associate_application = self.create_application(
            "associate",
            Affiliation.Type.ASSOCIATE,
            previous_campus=self.main_campus,
        )

        self.authenticate(self.clerk)

        response = self.client.get(self.applications_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        application_ids = [
            item["id"] for item in response.data["results"]
        ]

        self.assertIn(main_application.pk, application_ids)
        self.assertNotIn(other_application.pk, application_ids)
        self.assertNotIn(associate_application.pk, application_ids)

    def test_student_application_from_another_campus_cannot_be_approved(
        self,
    ):
        self.appoint(
            self.clerk,
            LeadershipAppointment.Role.CAMPUS_CLERK,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        _, _, application = self.create_application(
            "wrongcampusstudent",
            Affiliation.Type.STUDENT,
            church_campus=self.other_campus,
            study_campus=self.other_campus,
            requested_year_group=self.year_group,
        )

        self.authenticate(self.clerk)

        response = self.client.post(
            self.approve_url(application),
            {},
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

        application.refresh_from_db()
        self.assertEqual(application.status, "SUBMITTED")

    def test_student_approval_creates_affiliation_and_year_group_assignment(
        self,
    ):
        self.appoint(
            self.clerk,
            LeadershipAppointment.Role.CAMPUS_CLERK,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        applicant, profile, application = self.create_application(
            "approvedstudent",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.other_campus,
            requested_year_group=self.year_group,
        )

        self.authenticate(self.clerk)

        response = self.client.post(
            self.approve_url(application),
            {
                "decision_note": "Membership verified.",
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
        )

        application.refresh_from_db()

        self.assertEqual(application.status, "APPROVED")
        self.assertEqual(application.reviewed_by, self.clerk)
        self.assertIsNotNone(application.reviewed_at)

        affiliation = Affiliation.objects.get(
            profile=profile,
            affiliation_type=Affiliation.Type.STUDENT,
            is_active=True,
        )

        self.assertEqual(affiliation.campus, self.main_campus)

        assignment = YearGroupAssignment.objects.get(
            profile=profile,
            is_current=True,
        )

        self.assertEqual(assignment.year_group, self.year_group)
        self.assertEqual(assignment.assigned_by, self.clerk)

    def test_student_approval_can_use_a_different_year_group(self):
        self.appoint(
            self.clerk,
            LeadershipAppointment.Role.CAMPUS_CLERK,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        _, profile, application = self.create_application(
            "yeargroupchange",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
            requested_year_group=self.year_group,
        )

        self.authenticate(self.clerk)

        response = self.client.post(
            self.approve_url(application),
            {
                "year_group": self.other_year_group.pk,
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
        )

        assignment = YearGroupAssignment.objects.get(
            profile=profile,
            is_current=True,
        )

        self.assertEqual(
            assignment.year_group,
            self.other_year_group,
        )

    def test_student_application_without_year_group_cannot_be_approved(
        self,
    ):
        self.appoint(
            self.clerk,
            LeadershipAppointment.Role.CAMPUS_CLERK,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        _, profile, application = self.create_application(
            "nogroupstudent",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
        )

        self.authenticate(self.clerk)

        response = self.client.post(
            self.approve_url(application),
            {},
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        self.assertFalse(
            Affiliation.objects.filter(
                profile=profile,
                affiliation_type=Affiliation.Type.STUDENT,
            ).exists()
        )

    # ---------------------------------------------------------
    # Associate application review
    # ---------------------------------------------------------

    def test_campus_elder_sees_only_associate_applications_for_own_campus(
        self,
    ):
        self.appoint(
            self.elder,
            LeadershipAppointment.Role.CAMPUS_ELDER,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        _, _, main_application = self.create_application(
            "associatmain",
            Affiliation.Type.ASSOCIATE,
            previous_campus=self.main_campus,
        )

        _, _, other_application = self.create_application(
            "associateother",
            Affiliation.Type.ASSOCIATE,
            previous_campus=self.other_campus,
        )

        _, _, student_application = self.create_application(
            "studentforassociate",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
            requested_year_group=self.year_group,
        )

        self.authenticate(self.elder)

        response = self.client.get(self.applications_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        application_ids = [
            item["id"] for item in response.data["results"]
        ]

        self.assertIn(main_application.pk, application_ids)
        self.assertNotIn(other_application.pk, application_ids)
        self.assertNotIn(student_application.pk, application_ids)

    def test_associate_approval_preserves_existing_student_affiliation(
        self,
    ):
        self.appoint(
            self.elder,
            LeadershipAppointment.Role.CAMPUS_ELDER,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        _, profile, application = self.create_application(
            "approvedassociate",
            Affiliation.Type.ASSOCIATE,
            previous_campus=self.main_campus,
        )

        original_student_affiliation = Affiliation.objects.create(
            profile=profile,
            affiliation_type=Affiliation.Type.STUDENT,
            campus=self.main_campus,
        )

        self.authenticate(self.elder)

        response = self.client.post(
            self.approve_url(application),
            {
                "decision_note": "Former student membership verified.",
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
        )

        original_student_affiliation.refresh_from_db()

        self.assertTrue(original_student_affiliation.is_active)

        associate_affiliation = Affiliation.objects.get(
            profile=profile,
            affiliation_type=Affiliation.Type.ASSOCIATE,
            is_active=True,
        )

        self.assertEqual(
            associate_affiliation.campus,
            self.main_campus,
        )

        self.assertEqual(
            Affiliation.objects.filter(profile=profile).count(),
            2,
        )

    # ---------------------------------------------------------
    # Overall application review
    # ---------------------------------------------------------

    def test_overall_leader_sees_patron_matron_and_pastor_applications(
        self,
    ):
        self.appoint(
            self.overall_head,
            LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
            LeadershipAppointment.Scope.OVERALL,
        )

        _, _, patron_application = self.create_application(
            "patron",
            Affiliation.Type.PATRON,
            church_campus=self.main_campus,
        )

        _, _, matron_application = self.create_application(
            "matron",
            Affiliation.Type.MATRON,
            church_campus=self.main_campus,
        )

        _, _, pastor_application = self.create_application(
            "pastor",
            Affiliation.Type.PASTOR,
        )

        _, _, student_application = self.create_application(
            "overallstudent",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
            requested_year_group=self.year_group,
        )

        self.authenticate(self.overall_head)

        response = self.client.get(self.applications_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        application_ids = [
            item["id"] for item in response.data["results"]
        ]

        self.assertIn(patron_application.pk, application_ids)
        self.assertIn(matron_application.pk, application_ids)
        self.assertIn(pastor_application.pk, application_ids)
        self.assertNotIn(student_application.pk, application_ids)

    def test_overall_clerk_can_approve_pastor_without_campus(self):
        self.appoint(
            self.overall_clerk,
            LeadershipAppointment.Role.OVERALL_CHURCH_CLERK,
            LeadershipAppointment.Scope.OVERALL,
        )

        _, profile, application = self.create_application(
            "approvedpastor",
            Affiliation.Type.PASTOR,
        )

        self.authenticate(self.overall_clerk)

        response = self.client.post(
            self.approve_url(application),
            {},
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
        )

        affiliation = Affiliation.objects.get(
            profile=profile,
            affiliation_type=Affiliation.Type.PASTOR,
        )

        self.assertIsNone(affiliation.campus)
        self.assertTrue(affiliation.is_active)

    # ---------------------------------------------------------
    # Decline and security tests
    # ---------------------------------------------------------

    def test_reviewer_can_decline_application_with_decision_note(self):
        self.appoint(
            self.clerk,
            LeadershipAppointment.Role.CAMPUS_CLERK,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        _, profile, application = self.create_application(
            "declinedstudent",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
            requested_year_group=self.year_group,
        )

        self.authenticate(self.clerk)

        response = self.client.post(
            self.decline_url(application),
            {
                "decision_note": "Please provide the required membership details.",
            },
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
        )

        application.refresh_from_db()

        self.assertEqual(application.status, "DECLINED")
        self.assertEqual(application.reviewed_by, self.clerk)
        self.assertEqual(
            application.decision_note,
            "Please provide the required membership details.",
        )

        self.assertFalse(
            Affiliation.objects.filter(profile=profile).exists()
        )

    def test_reviewer_cannot_decline_without_a_decision_note(self):
        self.appoint(
            self.clerk,
            LeadershipAppointment.Role.CAMPUS_CLERK,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        _, _, application = self.create_application(
            "missingnote",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
            requested_year_group=self.year_group,
        )

        self.authenticate(self.clerk)

        response = self.client.post(
            self.decline_url(application),
            {},
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        application.refresh_from_db()
        self.assertEqual(application.status, "SUBMITTED")

    def test_applicant_cannot_review_own_application(self):
        applicant, _, application = self.create_application(
            "selfreview",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
            requested_year_group=self.year_group,
        )

        self.appoint(
            applicant,
            LeadershipAppointment.Role.CAMPUS_CLERK,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        self.authenticate(applicant)

        response = self.client.post(
            self.approve_url(application),
            {},
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

        application.refresh_from_db()
        self.assertEqual(application.status, "SUBMITTED")

    def test_ordinary_member_cannot_approve_application(self):
        _, _, application = self.create_application(
            "unauthorisedstudent",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
            requested_year_group=self.year_group,
        )

        self.authenticate(self.member)

        response = self.client.post(
            self.approve_url(application),
            {},
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_application_cannot_be_approved_twice(self):
        self.appoint(
            self.clerk,
            LeadershipAppointment.Role.CAMPUS_CLERK,
            LeadershipAppointment.Scope.CAMPUS,
            self.main_campus,
        )

        _, profile, application = self.create_application(
            "doubleapproval",
            Affiliation.Type.STUDENT,
            church_campus=self.main_campus,
            study_campus=self.main_campus,
            requested_year_group=self.year_group,
        )

        self.authenticate(self.clerk)

        first_response = self.client.post(
            self.approve_url(application),
            {},
        )

        self.assertEqual(
            first_response.status_code,
            status.HTTP_200_OK,
        )

        second_response = self.client.post(
            self.approve_url(application),
            {},
        )

        self.assertEqual(
            second_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        self.assertEqual(
            Affiliation.objects.filter(
                profile=profile,
                affiliation_type=Affiliation.Type.STUDENT,
            ).count(),
            1,
        )
