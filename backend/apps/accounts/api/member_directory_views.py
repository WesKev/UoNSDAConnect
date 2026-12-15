from django.db.models import Q
from django.utils import timezone

from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import MemberProfile, Affiliation
from apps.accounts.leadership_models import LeadershipAppointment


def current_leadership(user):
    today = timezone.localdate()

    return LeadershipAppointment.objects.filter(
        user=user,
        is_active=True,
        starts_on__lte=today,
    ).filter(
        Q(ends_on__isnull=True) | Q(ends_on__gte=today)
    )


class MemberDirectoryAffiliationSerializer(serializers.ModelSerializer):
    campus_name = serializers.CharField(
        source="campus.name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = Affiliation
        fields = (
            "id",
            "affiliation_type",
            "campus",
            "campus_name",
            "start_date",
            "end_date",
        )


class MemberDirectorySerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(
        source="user.id",
        read_only=True,
    )
    first_name = serializers.CharField(
        source="user.first_name",
        read_only=True,
    )
    last_name = serializers.CharField(
        source="user.last_name",
        read_only=True,
    )
    full_name = serializers.CharField(
        source="user.get_full_name",
        read_only=True,
    )
    email = serializers.EmailField(
        source="user.email",
        read_only=True,
    )
    phone = serializers.CharField(
        source="user.phone",
        read_only=True,
    )
    affiliations = serializers.SerializerMethodField()

    class Meta:
        model = MemberProfile
        fields = (
            "id",
            "user_id",
            "first_name",
            "last_name",
            "full_name",
            "email",
            "phone",
            "gender_category",
            "affiliations",
        )

    def get_affiliations(self, obj):
        affiliations = obj.affiliations.filter(
            is_active=True,
        ).select_related("campus")

        return MemberDirectoryAffiliationSerializer(
            affiliations,
            many=True,
        ).data


class MemberDirectoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        if not user.is_active:
            return Response(
                {"detail": "Your account is inactive."},
                status=status.HTTP_403_FORBIDDEN,
            )

        leadership = current_leadership(user)

        is_global = (
            user.is_staff
            or user.is_superuser
            or leadership.filter(
                role=LeadershipAppointment.Role.OVERALL_HEAD_ELDER,
                scope=LeadershipAppointment.Scope.OVERALL,
                campus__isnull=True,
            ).exists()
            or leadership.filter(
                role=LeadershipAppointment.Role.OVERALL_CHURCH_CLERK,
                scope=LeadershipAppointment.Scope.OVERALL,
                campus__isnull=True,
            ).exists()
        )

        campus_ids = list(
            leadership.filter(
                role=LeadershipAppointment.Role.CAMPUS_CLERK,
                scope=LeadershipAppointment.Scope.CAMPUS,
                campus__isnull=False,
            ).values_list(
                "campus_id",
                flat=True,
            ).distinct()
        )

        if not is_global and not campus_ids:
            return Response(
                {
                    "detail": (
                        "You are not authorised to access "
                        "the member directory."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        queryset = MemberProfile.objects.filter(
            user__is_active=True,
            affiliations__is_active=True,
        )

        if not is_global:
            queryset = queryset.filter(
                affiliations__campus_id__in=campus_ids,
                affiliations__campus__isnull=False,
            )

        search = request.query_params.get("search", "").strip()

        if search:
            queryset = queryset.filter(
                Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__email__icontains=search)
                | Q(user__phone__icontains=search)
            )

        affiliation_type = request.query_params.get(
            "affiliation_type",
            "",
        ).strip().upper()

        valid_types = {
            choice[0]
            for choice in Affiliation.Type.choices
        }

        if affiliation_type:
            if affiliation_type not in valid_types:
                return Response(
                    {"detail": "Invalid affiliation type."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            queryset = queryset.filter(
                affiliations__is_active=True,
                affiliations__affiliation_type=affiliation_type,
            )

            if not is_global:
                queryset = queryset.filter(
                    affiliations__campus_id__in=campus_ids,
                )

        campus_id = request.query_params.get("campus")

        if campus_id:
            try:
                campus_id = int(campus_id)
            except (TypeError, ValueError):
                return Response(
                    {"detail": "Invalid campus ID."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not is_global and campus_id not in campus_ids:
                return Response(
                    {
                        "detail": (
                            "You cannot access members "
                            "from this campus."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            queryset = queryset.filter(
                affiliations__is_active=True,
                affiliations__campus_id=campus_id,
            )

        try:
            limit = int(
                request.query_params.get("limit", 30)
            )
        except (TypeError, ValueError):
            limit = 30

        limit = max(1, min(limit, 100))

        queryset = (
            queryset
            .select_related("user")
            .distinct()
            .order_by(
                "user__first_name",
                "user__last_name",
            )
        )

        count = queryset.count()

        return Response({
            "count": count,
            "results": MemberDirectorySerializer(
                queryset[:limit],
                many=True,
            ).data,
        })