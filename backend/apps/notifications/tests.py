
from django.utils import timezone

from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import (
    User,
    MemberProfile,
    Affiliation,
)
from apps.accounts.leadership_models import LeadershipAppointment
from apps.church.models import Campus
from apps.notifications.models import (
    Notification,
    NotificationRecipient,
)


class NotificationAPITests(APITestCase):
    def setUp(self):
        self.today = timezone.localdate()

        self.main_campus = Campus.objects.create(
            name="Notification Main",
            code="NMAIN",
        )
        self.other_campus = Campus.objects.create(
            name="Notification Other",
            code="NOTHER",
        )

        self.overall_leader = self.create_user("overall")
        self.campus_leader = self.create_user("campusleader")
        self.student = self.create_user("student")
        self.associate = self.create_user("associate")
        self.other_student = self.create_user("otherstudent")

        self.create_profile(
            self.student,
            MemberProfile.GenderCategory.SENTINEL,
            Affiliation.Type.STUDENT,
            self.main_campus,
        )
        self.create_profile(
            self.associate,
            MemberProfile.GenderCategory.PEARL,
            Affiliation.Type.ASSOCIATE,
            self.main_campus,
        )
        self.create_profile(
            self.other_student,
            MemberProfile.GenderCategory.SENTINEL,
            Affiliation.Type.STUDENT,
            self.other_campus,
        )

        LeadershipAppointment.objects.create(
            user=self.overall_leader,
            role=LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
            scope=LeadershipAppointment.Scope.OVERALL,
            starts_on=self.today,
            is_active=True,
        )

        LeadershipAppointment.objects.create(
            user=self.campus_leader,
            role=LeadershipAppointment.Role.CAMPUS_ASSOCIATE_HEAD,
            scope=LeadershipAppointment.Scope.CAMPUS,
            campus=self.main_campus,
            starts_on=self.today,
            is_active=True,
        )

        self.url = "/api/v1/notifications/"

    def create_user(self, identifier):
        return User.objects.create_user(
            email=f"{identifier}@example.com",
            phone=f"+254700{len(identifier):02d}{sum(map(ord, identifier)):06d}",
            password="TestPassword123!",
            first_name=identifier.capitalize(),
            last_name="Test",
        )

    def create_profile(
        self,
        user,
        gender,
        affiliation_type,
        campus,
    ):
        profile = MemberProfile.objects.create(
            user=user,
            gender_category=gender,
        )
        Affiliation.objects.create(
            profile=profile,
            affiliation_type=affiliation_type,
            campus=campus,
        )
        return profile

    def test_overall_leader_can_send_campus_notification(self):
        self.client.force_authenticate(self.overall_leader)

        response = self.client.post(
            self.url,
            {
                "title": "Main Campus Update",
                "message": "Important campus announcement.",
                "audiences": [
                    {
                        "audience_type": "CAMPUS",
                        "campus": self.main_campus.pk,
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
        )

        notification = Notification.objects.get(
            title="Main Campus Update",
        )

        recipient_ids = set(
            notification.recipient_records.values_list(
                "user_id",
                flat=True,
            )
        )

        self.assertEqual(
            recipient_ids,
            {self.student.pk, self.associate.pk},
        )

    def test_campus_leader_cannot_send_everyone_notification(self):
        self.client.force_authenticate(self.campus_leader)

        response = self.client.post(
            self.url,
            {
                "title": "Unauthorised Broadcast",
                "message": "This must not be sent church-wide.",
                "audiences": [
                    {
                        "audience_type": "EVERYONE",
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.assertFalse(
            Notification.objects.filter(
                title="Unauthorised Broadcast",
            ).exists()
        )

    def test_campus_leader_cannot_target_another_campus(self):
        self.client.force_authenticate(self.campus_leader)

        response = self.client.post(
            self.url,
            {
                "title": "Wrong Campus",
                "message": "This is outside the sender's scope.",
                "audiences": [
                    {
                        "audience_type": "CAMPUS",
                        "campus": self.other_campus.pk,
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_campus_leader_can_target_own_campus_associates(self):
        self.client.force_authenticate(self.campus_leader)

        response = self.client.post(
            self.url,
            {
                "title": "Associate Update",
                "message": "For campus Associates.",
                "audiences": [
                    {
                        "audience_type": "CAMPUS_AFFILIATION",
                        "campus": self.main_campus.pk,
                        "affiliation_type": "ASSOCIATE",
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_201_CREATED,
            response.data,
        )

        notification = Notification.objects.get(
            title="Associate Update",
        )

        self.assertEqual(
            list(
                notification.recipient_records.values_list(
                    "user_id",
                    flat=True,
                )
            ),
            [self.associate.pk],
        )

    def test_campus_associate_head_cannot_target_other_campus_associates(
        self,
    ):
        self.client.force_authenticate(self.campus_leader)

        response = self.client.post(
            self.url,
            {
                "title": "Other Campus Associate Update",
                "message": "This is outside the sender's campus.",
                "audiences": [
                    {
                        "audience_type": "CAMPUS_AFFILIATION",
                        "campus": self.other_campus.pk,
                        "affiliation_type": "ASSOCIATE",
                    }
                ],
            },
            format="json",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_notification_recipient_can_mark_notification_read(self):
        notification = Notification.objects.create(
            title="Read Tracking",
            message="Read this announcement.",
            sender=self.overall_leader,
        )

        recipient = NotificationRecipient.objects.create(
            notification=notification,
            user=self.student,
        )

        self.client.force_authenticate(self.student)

        response = self.client.post(
            f"{self.url}{notification.pk}/read/",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
        )

        recipient.refresh_from_db()
        self.assertIsNotNone(recipient.read_at)

    def test_user_cannot_mark_another_users_notification_read(self):
        notification = Notification.objects.create(
            title="Private Recipient",
            message="This belongs to another user.",
            sender=self.overall_leader,
        )

        NotificationRecipient.objects.create(
            notification=notification,
            user=self.student,
        )

        self.client.force_authenticate(self.associate)

        response = self.client.post(
            f"{self.url}{notification.pk}/read/",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_notification_list_only_shows_users_own_notifications(self):
        notification = Notification.objects.create(
            title="Student Only",
            message="For one student.",
            sender=self.overall_leader,
        )

        NotificationRecipient.objects.create(
            notification=notification,
            user=self.student,
        )

        self.client.force_authenticate(self.student)

        response = self.client.get(self.url)

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
        )

        titles = [
            item["title"]
            for item in response.data["results"]
        ]

        self.assertIn("Student Only", titles)

        self.client.force_authenticate(self.associate)

        other_response = self.client.get(self.url)

        other_titles = [
            item["title"]
            for item in other_response.data["results"]
        ]

        self.assertNotIn("Student Only", other_titles)

    def test_unread_count_only_counts_current_users_unread_notifications(
        self,
    ):
        notification = Notification.objects.create(
            title="Unread",
            message="Unread announcement.",
            sender=self.overall_leader,
        )

        NotificationRecipient.objects.create(
            notification=notification,
            user=self.student,
        )

        self.client.force_authenticate(self.student)

        response = self.client.get(
            f"{self.url}unread-count/",
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(response.data["unread_count"], 1)
