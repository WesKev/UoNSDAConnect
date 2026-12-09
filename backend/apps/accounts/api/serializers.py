
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers

from apps.church.models import Campus, YearGroup
from apps.accounts.models import (
    Affiliation,
    AffiliationApplication,
    MemberProfile,
    User,
)


class CampusSerializer(serializers.ModelSerializer):
    class Meta:
        model = Campus
        fields = ["id", "name", "code"]


class YearGroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = YearGroup
        fields = ["id", "name", "description", "display_order"]


class UserSummarySerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(
        source="get_full_name",
        read_only=True,
    )

    class Meta:
        model = User
        fields = ["id", "first_name", "last_name", "full_name", "email", "phone"]


class AffiliationSerializer(serializers.ModelSerializer):
    campus_name = serializers.CharField(
        source="campus.name",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Affiliation
        fields = [
            "id",
            "affiliation_type",
            "campus",
            "campus_name",
            "is_active",
            "start_date",
            "end_date",
        ]


class ApplicationReadSerializer(serializers.ModelSerializer):
    church_campus_name = serializers.CharField(
        source="church_campus.name",
        read_only=True,
        default=None,
    )
    study_campus_name = serializers.CharField(
        source="study_campus.name",
        read_only=True,
        default=None,
    )
    previous_campus_name = serializers.CharField(
        source="previous_campus.name",
        read_only=True,
        default=None,
    )
    requested_year_group_name = serializers.CharField(
        source="requested_year_group.name",
        read_only=True,
        default=None,
    )
    reviewed_by_name = serializers.CharField(
        source="reviewed_by.get_full_name",
        read_only=True,
        default=None,
    )

    class Meta:
        model = AffiliationApplication
        fields = [
            "id",
            "requested_affiliation",
            "status",
            "church_campus",
            "church_campus_name",
            "study_campus",
            "study_campus_name",
            "requested_year_group",
            "requested_year_group_name",
            "previous_campus",
            "previous_campus_name",
            "graduation_year",
            "additional_information",
            "decision_note",
            "reviewed_by_name",
            "submitted_at",
            "reviewed_at",
            "created_at",
        ]
        read_only_fields = fields


class RegistrationSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=100)
    last_name = serializers.CharField(max_length=100)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=20)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
    )

    requested_affiliation = serializers.ChoiceField(
        choices=Affiliation.Type.choices,
    )
    gender_category = serializers.ChoiceField(
        choices=MemberProfile.GenderCategory.choices,
    )
    profile_photo = serializers.FileField(
        required=False,
        allow_null=True,
    )
    date_of_birth = serializers.DateField(
        required=False,
        allow_null=True,
    )

    church_campus = serializers.PrimaryKeyRelatedField(
        queryset=Campus.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    study_campus = serializers.PrimaryKeyRelatedField(
        queryset=Campus.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    requested_year_group = serializers.PrimaryKeyRelatedField(
        queryset=YearGroup.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    previous_campus = serializers.PrimaryKeyRelatedField(
        queryset=Campus.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    graduation_year = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1950,
        max_value=timezone.localdate().year + 1,
    )
    additional_information = serializers.CharField(
        required=False,
        allow_blank=True,
    )

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "An account with this email address already exists."
            )
        return value

    def validate_phone(self, value):
        value = "".join(value.split())
        if User.objects.filter(phone=value).exists():
            raise serializers.ValidationError(
                "An account with this phone number already exists."
            )
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({
                "confirm_password": "The passwords do not match."
            })

        temporary_user = User(
            email=attrs["email"],
            phone=attrs["phone"],
            first_name=attrs["first_name"],
            last_name=attrs["last_name"],
        )
        try:
            validate_password(attrs["password"], user=temporary_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({
                "password": list(exc.messages)
            })

        self._validate_application_fields(attrs)
        return attrs

    @staticmethod
    def _validate_application_fields(attrs):
        affiliation = attrs["requested_affiliation"]
        church = attrs.get("church_campus")
        study = attrs.get("study_campus")
        year_group = attrs.get("requested_year_group")
        previous = attrs.get("previous_campus")

        errors = {}

        if affiliation == Affiliation.Type.STUDENT:
            if not church:
                errors["church_campus"] = "Select your UoNSDA church campus."
            if not study:
                errors["study_campus"] = "Select your study campus."
            if previous:
                errors["previous_campus"] = (
                    "This field is only for Associate applications."
                )

        elif affiliation == Affiliation.Type.ASSOCIATE:
            if not previous:
                errors["previous_campus"] = (
                    "Select your former UoNSDA campus."
                )
            if church or study or year_group:
                errors["previous_campus"] = (
                    "Associate applications use the former campus field only."
                )

        elif affiliation in [
            Affiliation.Type.PATRON,
            Affiliation.Type.MATRON,
        ]:
            if not church:
                errors["church_campus"] = (
                    "Select the church campus you are linked to."
                )
            if study or year_group or previous:
                errors["church_campus"] = (
                    "Patrons and Matrons do not have study campus, "
                    "Year Group or previous campus selections."
                )

        elif affiliation == Affiliation.Type.PASTOR:
            if any([church, study, year_group, previous]):
                errors["requested_affiliation"] = (
                    "Pastor applications are Overall-only. "
                    "Do not select a campus or Year Group."
                )

        if affiliation != Affiliation.Type.STUDENT and year_group:
            errors["requested_year_group"] = (
                "Only Student applicants may request a Year Group."
            )

        if errors:
            raise serializers.ValidationError(errors)

    @transaction.atomic
    def create(self, validated_data):
        validated_data.pop("confirm_password")
        password = validated_data.pop("password")

        application_fields = {
            "requested_affiliation": validated_data.pop(
                "requested_affiliation"
            ),
            "church_campus": validated_data.pop("church_campus", None),
            "study_campus": validated_data.pop("study_campus", None),
            "requested_year_group": validated_data.pop(
                "requested_year_group", None
            ),
            "previous_campus": validated_data.pop("previous_campus", None),
            "graduation_year": validated_data.pop("graduation_year", None),
            "additional_information": validated_data.pop(
                "additional_information", ""
            ),
        }

        profile_fields = {
            "gender_category": validated_data.pop("gender_category"),
            "profile_photo": validated_data.pop("profile_photo", None),
            "date_of_birth": validated_data.pop("date_of_birth", None),
        }

        user = User.objects.create_user(
            password=password,
            **validated_data,
        )

        profile = MemberProfile.objects.create(
            user=user,
            **profile_fields,
        )

        application = AffiliationApplication(
            profile=profile,
            status=AffiliationApplication.Status.SUBMITTED,
            submitted_at=timezone.now(),
            **application_fields,
        )

        try:
            application.full_clean()
            application.save()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                getattr(exc, "message_dict", {"detail": exc.messages})
            )
        except IntegrityError:
            raise serializers.ValidationError({
                "detail": "A pending application already exists."
            })

        return user


class AdditionalApplicationSerializer(serializers.Serializer):
    requested_affiliation = serializers.ChoiceField(
        choices=Affiliation.Type.choices,
    )
    church_campus = serializers.PrimaryKeyRelatedField(
        queryset=Campus.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    study_campus = serializers.PrimaryKeyRelatedField(
        queryset=Campus.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    requested_year_group = serializers.PrimaryKeyRelatedField(
        queryset=YearGroup.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    previous_campus = serializers.PrimaryKeyRelatedField(
        queryset=Campus.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    graduation_year = serializers.IntegerField(
        required=False,
        allow_null=True,
        min_value=1950,
        max_value=timezone.localdate().year + 1,
    )
    additional_information = serializers.CharField(
        required=False,
        allow_blank=True,
    )

    def validate(self, attrs):
        RegistrationSerializer._validate_application_fields(attrs)

        profile = self.context["request"].user.member_profile
        affiliation = attrs["requested_affiliation"]

        if profile.affiliations.filter(
            affiliation_type=affiliation,
            is_active=True,
        ).exists():
            raise serializers.ValidationError({
                "requested_affiliation": (
                    "You already have an active affiliation of this type."
                )
            })

        if profile.applications.filter(
            requested_affiliation=affiliation,
            status__in=[
                AffiliationApplication.Status.DRAFT,
                AffiliationApplication.Status.SUBMITTED,
                AffiliationApplication.Status.UNDER_REVIEW,
            ],
        ).exists():
            raise serializers.ValidationError({
                "requested_affiliation": (
                    "You already have a pending application of this type."
                )
            })

        return attrs

    def create(self, validated_data):
        profile = self.context["request"].user.member_profile
        application = AffiliationApplication(
            profile=profile,
            status=AffiliationApplication.Status.SUBMITTED,
            submitted_at=timezone.now(),
            **validated_data,
        )

        try:
            application.full_clean()
            application.save()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                getattr(exc, "message_dict", {"detail": exc.messages})
            )
        except IntegrityError:
            raise serializers.ValidationError({
                "detail": "A pending application already exists."
            })

        return application


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = MemberProfile
        fields = ["profile_photo", "date_of_birth"]


class AccountUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["first_name", "last_name"]
