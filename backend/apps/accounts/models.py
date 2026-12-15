from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin

from .managers import UserManager


class User(AbstractBaseUser, PermissionsMixin):
    email = models.EmailField(unique=True, db_index=True)
    phone = models.CharField(max_length=20, unique=True, db_index=True)
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["phone", "first_name", "last_name"]

    class Meta:
        ordering = ["first_name", "last_name"]
        verbose_name = "User"
        verbose_name_plural = "Users"

    def __str__(self):
        return f"{self.get_full_name()} ({self.email})"

    def get_full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    def get_short_name(self):
        return self.first_name


class MemberProfile(models.Model):
    class GenderCategory(models.TextChoices):
        SENTINEL = "SENTINEL", "Sentinel"
        PEARL = "PEARL", "Pearl"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="member_profile",
    )
    gender_category = models.CharField(
        max_length=10,
        choices=GenderCategory.choices,
    )
    profile_photo = models.ImageField(
        upload_to="profile_photos/",
        blank=True,
        null=True,
    )
    date_of_birth = models.DateField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Member Profile"
        verbose_name_plural = "Member Profiles"

    def __str__(self):
        return f"Profile: {self.user.get_full_name()}"


class Affiliation(models.Model):
    class Type(models.TextChoices):
        STUDENT = "STUDENT", "Student"
        ASSOCIATE = "ASSOCIATE", "Associate"
        PATRON = "PATRON", "Patron"
        MATRON = "MATRON", "Matron"
        PASTOR = "PASTOR", "Pastor"

    profile = models.ForeignKey(
        MemberProfile,
        on_delete=models.PROTECT,
        related_name="affiliations",
    )
    affiliation_type = models.CharField(
        max_length=12,
        choices=Type.choices,
    )
    campus = models.ForeignKey(
        "church.Campus",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="affiliations",
    )
    is_active = models.BooleanField(default=True)
    start_date = models.DateField(default=timezone.localdate)
    end_date = models.DateField(blank=True, null=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["affiliation_type", "start_date"]
        verbose_name = "Affiliation"
        verbose_name_plural = "Affiliations"
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "affiliation_type"],
                condition=Q(is_active=True),
                name="unique_active_profile_affiliation",
            ),
        ]

    def clean(self):
        if self.affiliation_type == self.Type.PASTOR and self.campus_id:
            raise ValidationError(
                {
                    "campus": (
                        "Pastors have an Overall affiliation, "
                        "not a campus affiliation."
                    )
                }
            )

        if self.affiliation_type != self.Type.PASTOR and not self.campus_id:
            raise ValidationError(
                {"campus": "A campus is required for this affiliation."}
            )

        if self.end_date and self.end_date < self.start_date:
            raise ValidationError(
                {
                    "end_date": (
                        "The end date cannot be before the start date."
                    )
                }
            )

    def __str__(self):
        campus_name = self.campus.name if self.campus else "Overall"
        return (
            f"{self.get_affiliation_type_display()} — "
            f"{self.profile.user.get_full_name()} ({campus_name})"
        )


class AffiliationApplication(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        SUBMITTED = "SUBMITTED", "Submitted"
        UNDER_REVIEW = "UNDER_REVIEW", "Under review"
        APPROVED = "APPROVED", "Approved"
        DECLINED = "DECLINED", "Declined"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"

    profile = models.ForeignKey(
        MemberProfile,
        on_delete=models.PROTECT,
        related_name="applications",
    )
    requested_affiliation = models.CharField(
        max_length=12,
        choices=Affiliation.Type.choices,
    )
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.DRAFT,
    )

    # Student application details
    church_campus = models.ForeignKey(
        "church.Campus",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="student_church_applications",
    )
    study_campus = models.ForeignKey(
        "church.Campus",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="student_study_applications",
    )
    other_study_campus = models.CharField(
        max_length=150,
        blank=True,
    )
    requested_year_group = models.ForeignKey(
        "church.YearGroup",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="year_group_applications",
    )

    # Associate application details
    previous_campus = models.ForeignKey(
        "church.Campus",
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="associate_applications",
    )
    graduation_year = models.PositiveSmallIntegerField(
        blank=True,
        null=True,
    )

    # Additional information for the reviewing leadership
    additional_information = models.TextField(blank=True)
    decision_note = models.TextField(blank=True)

    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        blank=True,
        null=True,
        related_name="reviewed_affiliation_applications",
    )
    submitted_at = models.DateTimeField(blank=True, null=True)
    reviewed_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Affiliation Application"
        verbose_name_plural = "Affiliation Applications"
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "requested_affiliation"],
                condition=Q(
                    status__in=["DRAFT", "SUBMITTED", "UNDER_REVIEW"]
                ),
                name="unique_pending_affiliation_application",
            ),
        ]

    def clean(self):
        errors = {}
        other_study_campus = (self.other_study_campus or "").strip()

        if self.requested_affiliation == Affiliation.Type.STUDENT:
            if not self.church_campus_id:
                errors["church_campus"] = (
                    "Select your UoNSDA church campus."
                )

            if self.study_campus_id and other_study_campus:
                errors["other_study_campus"] = (
                    "Select either a listed study campus or enter "
                    "another institution, not both."
                )
            elif not self.study_campus_id and not other_study_campus:
                errors["study_campus"] = (
                    "Select your study campus or enter the name "
                    "of your institution."
                )

            if self.previous_campus_id:
                errors["previous_campus"] = (
                    "This field is only for Associate applications."
                )

        elif self.requested_affiliation == Affiliation.Type.ASSOCIATE:
            if not self.previous_campus_id:
                errors["previous_campus"] = (
                    "Select your former UoNSDA campus."
                )

            if self.church_campus_id or self.study_campus_id:
                errors["church_campus"] = (
                    "Use the former campus field for Associate applications."
                )

            if other_study_campus:
                errors["other_study_campus"] = (
                    "This field is only for Student applications."
                )

        elif self.requested_affiliation in [
            Affiliation.Type.PATRON,
            Affiliation.Type.MATRON,
        ]:
            if not self.church_campus_id:
                errors["church_campus"] = (
                    "Select the church campus you are linked to."
                )

            if (
                self.study_campus_id
                or self.requested_year_group_id
                or other_study_campus
            ):
                errors["study_campus"] = (
                    "Patrons and Matrons do not have study campus "
                    "or Year Group assignments."
                )

        elif self.requested_affiliation == Affiliation.Type.PASTOR:
            if any([
                self.church_campus_id,
                self.study_campus_id,
                self.previous_campus_id,
                self.requested_year_group_id,
                other_study_campus,
            ]):
                errors["church_campus"] = (
                    "Pastor applications are Overall-only and must not "
                    "have campus or Year Group selections."
                )

        if (
            self.requested_affiliation != Affiliation.Type.STUDENT
            and self.requested_year_group_id
        ):
            errors["requested_year_group"] = (
                "Only Student applicants may request a Year Group."
            )

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return (
            f"{self.get_requested_affiliation_display()} application — "
            f"{self.profile.user.get_full_name()} "
            f"({self.get_status_display()})"
        )


class YearGroupAssignment(models.Model):
    profile = models.ForeignKey(
        MemberProfile,
        on_delete=models.PROTECT,
        related_name="year_group_assignments",
    )
    year_group = models.ForeignKey(
        "church.YearGroup",
        on_delete=models.PROTECT,
        related_name="member_assignments",
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="year_group_assignments_made",
    )
    assigned_at = models.DateTimeField(default=timezone.now)
    effective_from = models.DateField(default=timezone.localdate)
    effective_until = models.DateField(blank=True, null=True)
    is_current = models.BooleanField(default=True)
    reason = models.TextField(blank=True)

    class Meta:
        ordering = ["-effective_from", "-assigned_at"]
        verbose_name = "Year Group Assignment"
        verbose_name_plural = "Year Group Assignments"
        constraints = [
            models.UniqueConstraint(
                fields=["profile"],
                condition=Q(is_current=True),
                name="unique_current_year_group_per_profile",
            ),
        ]

    def clean(self):
        if self.effective_until and self.effective_until < self.effective_from:
            raise ValidationError(
                {
                    "effective_until": (
                        "The end date cannot be before the effective date."
                    )
                }
            )

    def __str__(self):
        status = "Current" if self.is_current else "Historical"
        return (
            f"{self.profile.user.get_full_name()} — "
            f"{self.year_group.name} ({status})"
        )