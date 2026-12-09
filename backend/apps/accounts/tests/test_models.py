
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.church.models import Campus, YearGroup
from apps.accounts.models import (
    User,
    MemberProfile,
    Affiliation,
    AffiliationApplication,
    YearGroupAssignment,
)


class MembershipModelTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="member@example.com",
            phone="+254700000001",
            password="TestPassword123!",
            first_name="Test",
            last_name="Member",
        )

        self.profile = MemberProfile.objects.create(
            user=self.user,
            gender_category=MemberProfile.GenderCategory.SENTINEL,
        )

        self.campus = Campus.objects.create(
            name="Test Campus",
            code="TEST",
        )

        self.year_group = YearGroup.objects.create(
            name="Test Year Group",
        )

    def test_member_profile_is_linked_to_one_user(self):
        self.assertEqual(self.profile.user, self.user)
        self.assertEqual(self.profile.gender_category, "SENTINEL")

    def test_member_can_hold_multiple_different_affiliations(self):
        student = Affiliation.objects.create(
            profile=self.profile,
            affiliation_type=Affiliation.Type.STUDENT,
            campus=self.campus,
        )

        associate = Affiliation.objects.create(
            profile=self.profile,
            affiliation_type=Affiliation.Type.ASSOCIATE,
            campus=self.campus,
        )

        self.assertEqual(self.profile.affiliations.count(), 2)
        self.assertEqual(student.affiliation_type, "STUDENT")
        self.assertEqual(associate.affiliation_type, "ASSOCIATE")

    def test_duplicate_active_affiliation_is_rejected(self):
        Affiliation.objects.create(
            profile=self.profile,
            affiliation_type=Affiliation.Type.STUDENT,
            campus=self.campus,
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Affiliation.objects.create(
                    profile=self.profile,
                    affiliation_type=Affiliation.Type.STUDENT,
                    campus=self.campus,
                )

    def test_pastor_cannot_be_assigned_to_a_campus(self):
        pastor = Affiliation(
            profile=self.profile,
            affiliation_type=Affiliation.Type.PASTOR,
            campus=self.campus,
        )

        with self.assertRaises(ValidationError):
            pastor.full_clean()

    def test_pastor_can_have_overall_affiliation(self):
        pastor = Affiliation(
            profile=self.profile,
            affiliation_type=Affiliation.Type.PASTOR,
        )

        pastor.full_clean()

    def test_student_application_requires_campus_and_study_campus(self):
        application = AffiliationApplication(
            profile=self.profile,
            requested_affiliation=Affiliation.Type.STUDENT,
        )

        with self.assertRaises(ValidationError):
            application.full_clean()

    def test_pastor_application_rejects_campus_and_year_group(self):
        application = AffiliationApplication(
            profile=self.profile,
            requested_affiliation=Affiliation.Type.PASTOR,
            church_campus=self.campus,
        )

        with self.assertRaises(ValidationError):
            application.full_clean()

    def test_year_group_assignment_records_official_assignment(self):
        assignment = YearGroupAssignment(
            profile=self.profile,
            year_group=self.year_group,
            assigned_by=self.user,
        )

        assignment.full_clean()
        assignment.save()

        self.assertEqual(
            self.profile.year_group_assignments.get(is_current=True),
            assignment,
        )

    def test_only_one_current_year_group_assignment_is_allowed(self):
        YearGroupAssignment.objects.create(
            profile=self.profile,
            year_group=self.year_group,
            assigned_by=self.user,
        )

        another_group = YearGroup.objects.create(
            name="Another Year Group",
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                YearGroupAssignment.objects.create(
                    profile=self.profile,
                    year_group=another_group,
                    assigned_by=self.user,
                )
