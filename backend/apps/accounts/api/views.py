
from django.contrib.auth import authenticate, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404

from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework import generics, permissions, status
from rest_framework.authtoken.models import Token
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import (
    AffiliationApplication,
    MemberProfile,
)
from apps.church.models import Campus, YearGroup
from apps.accounts.services import withdraw_affiliation_application

from .access import build_account_access
from .serializers import (
    AccountUpdateSerializer,
    AdditionalApplicationSerializer,
    ApplicationReadSerializer,
    CampusSerializer,
    ProfileUpdateSerializer,
    RegistrationSerializer,
    UserSummarySerializer,
    YearGroupSerializer,
)


class PublicCampusListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = CampusSerializer
    pagination_class = None

    def get_queryset(self):
        return Campus.objects.filter(is_active=True)


class PublicYearGroupListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = YearGroupSerializer
    pagination_class = None

    def get_queryset(self):
        return YearGroup.objects.filter(
            is_active=True
        ).order_by("display_order")


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)

        return Response(
            {
                "message": (
                    "Your account has been created. "
                    "You can now submit your membership application."
                ),
                "token": token.key,
                "user": UserSummarySerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        identifier = (
            request.data.get("identifier")
            or request.data.get("email")
            or request.data.get("phone")
        )
        password = request.data.get("password")

        if not identifier or not password:
            return Response(
                {
                    "detail": (
                        "Provide your email address or phone number "
                        "and password."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = authenticate(
            request,
            username=str(identifier).strip(),
            password=password,
        )

        if user is None:
            return Response(
                {"detail": "Invalid login credentials."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        token, _ = Token.objects.get_or_create(user=user)

        return Response({
            "message": "Login successful.",
            "token": token.key,
            "user": UserSummarySerializer(user).data,
        })


class LogoutView(APIView):
    def post(self, request):
        if request.auth:
            request.auth.delete()

        return Response(
            {"message": "You have been logged out."},
            status=status.HTTP_200_OK,
        )


class CurrentAccountView(APIView):
    def get(self, request):
        user = request.user

        try:
            profile = user.member_profile
        except MemberProfile.DoesNotExist:
            return Response(
                {"detail": "This account does not have a member profile."},
                status=status.HTTP_404_NOT_FOUND,
            )

        from .serializers import AffiliationSerializer

        return Response({
            "user": UserSummarySerializer(user).data,
            "profile": {
                "id": profile.id,
                "gender_category": profile.gender_category,
                "profile_photo": (
                    request.build_absolute_uri(profile.profile_photo.url)
                    if profile.profile_photo
                    else None
                ),
                "date_of_birth": profile.date_of_birth,
            },
            "affiliations": AffiliationSerializer(
                profile.affiliations.filter(is_active=True),
                many=True,
            ).data,
            "applications": ApplicationReadSerializer(
                profile.applications.all(),
                many=True,
            ).data,
            "access": build_account_access(user),
        })

    def patch(self, request):
        user = request.user

        account_serializer = AccountUpdateSerializer(
            user,
            data=request.data,
            partial=True,
        )
        account_serializer.is_valid(raise_exception=True)
        account_serializer.save()

        try:
            profile = user.member_profile
        except MemberProfile.DoesNotExist:
            return Response(
                {"detail": "Member profile not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        profile_serializer = ProfileUpdateSerializer(
            profile,
            data=request.data,
            partial=True,
        )
        profile_serializer.is_valid(raise_exception=True)
        profile_serializer.save()

        return Response({
            "message": "Account details updated.",
            "user": UserSummarySerializer(user).data,
        })


class ChangePasswordView(APIView):
    def post(self, request):
        current_password = request.data.get("current_password")
        new_password = request.data.get("new_password")

        if not current_password or not new_password:
            return Response(
                {
                    "detail": (
                        "Both current_password and new_password are required."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user

        if not user.check_password(current_password):
            return Response(
                {"current_password": "Your current password is incorrect."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            return Response(
                {"new_password": exc.messages},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new_password)
        user.save(update_fields=["password"])

        # Keep the current browser session authenticated.
        if request.auth:
            request.auth.delete()

        return Response({
            "message": (
                "Password changed. Please log in again using your new password."
            )
        })


class MyAffiliationApplicationListCreateView(generics.ListCreateAPIView):
    serializer_class = ApplicationReadSerializer

    def get_queryset(self):
        return AffiliationApplication.objects.filter(
            profile__user=self.request.user
        ).select_related(
            "church_campus",
            "study_campus",
            "requested_year_group",
            "previous_campus",
            "reviewed_by",
        )

    def get_serializer_class(self):
        if self.request.method == "POST":
            return AdditionalApplicationSerializer
        return ApplicationReadSerializer

    def get_serializer_context(self):
        return {
            **super().get_serializer_context(),
            "request": self.request,
        }


class MyAffiliationApplicationDetailView(generics.RetrieveAPIView):
    serializer_class = ApplicationReadSerializer
    lookup_url_kwarg = "application_id"

    def get_queryset(self):
        return AffiliationApplication.objects.filter(
            profile__user=self.request.user
        ).select_related(
            "church_campus",
            "study_campus",
            "requested_year_group",
            "previous_campus",
            "reviewed_by",
        )


class WithdrawApplicationView(APIView):

    def post(self, request, application_id):

        application = get_object_or_404(
            AffiliationApplication,
            id=application_id,
            profile__user=request.user,
        )

        try:
            application = withdraw_affiliation_application(
                application=application,
            )

        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages,
                code=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {
                "message": "Application withdrawn.",
                "application": ApplicationReadSerializer(
                    application
                ).data,
            },
            status=status.HTTP_200_OK,
        )