from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import (
    Affiliation,
    AffiliationApplication,
    YearGroupAssignment,
)


def _get_affiliation_campus(application):
    if application.requested_affiliation == Affiliation.Type.PASTOR:
        return None

    if application.requested_affiliation == Affiliation.Type.ASSOCIATE:
        return application.previous_campus

    return application.church_campus


def _lock_application(application):
    return (
        AffiliationApplication.objects
        .select_for_update()
        .select_related(
            "profile",
            "church_campus",
            "study_campus",
            "previous_campus",
            "requested_year_group",
        )
        .get(pk=application.pk)
    )


@transaction.atomic
def mark_affiliation_application_under_review(application, reviewer):
    """
    Move a submitted application into the review stage.
    """
    application = _lock_application(application)

    if application.status != AffiliationApplication.Status.SUBMITTED:
        raise ValidationError(
            "Only submitted applications can be moved under review."
        )

    application.status = AffiliationApplication.Status.UNDER_REVIEW
    application.reviewed_by = reviewer

    application.full_clean()
    application.save(
        update_fields=[
            "status",
            "reviewed_by",
            "updated_at",
        ]
    )

    return application


@transaction.atomic
def approve_affiliation_application(
    application,
    reviewer,
    year_group=None,
    decision_note="",
):
    """
    Approve an application and create its membership records.
    """
    application = _lock_application(application)

    if application.status not in {
        AffiliationApplication.Status.SUBMITTED,
        AffiliationApplication.Status.UNDER_REVIEW,
    }:
        raise ValidationError(
            "This application is no longer awaiting a decision."
        )

    affiliation_type = application.requested_affiliation

    if affiliation_type == Affiliation.Type.STUDENT:
        year_group = year_group or application.requested_year_group

        if year_group is None:
            raise ValidationError(
                "A Year Group must be selected before approving a student."
            )

    elif year_group is not None:
        raise ValidationError(
            "A Year Group can only be assigned to a student."
        )

    if Affiliation.objects.filter(
        profile=application.profile,
        affiliation_type=affiliation_type,
        is_active=True,
    ).exists():
        raise ValidationError(
            "The applicant already has an active affiliation of this type."
        )

    today = timezone.localdate()

    affiliation = Affiliation(
        profile=application.profile,
        affiliation_type=affiliation_type,
        campus=_get_affiliation_campus(application),
        is_active=True,
        start_date=today,
        notes=f"Approved from application #{application.pk}.",
    )

    affiliation.full_clean()
    affiliation.save()

    if affiliation_type == Affiliation.Type.STUDENT:

        current_assignment = (
            YearGroupAssignment.objects
            .select_for_update()
            .filter(
                profile=application.profile,
                is_current=True,
            )
            .first()
        )

        if current_assignment:
            current_assignment.is_current = False
            current_assignment.effective_until = today

            current_assignment.save(
                update_fields=[
                    "is_current",
                    "effective_until",
                ]
            )

        assignment = YearGroupAssignment(
            profile=application.profile,
            year_group=year_group,
            assigned_by=reviewer,
            effective_from=today,
            is_current=True,
            reason=f"Approved from application #{application.pk}.",
        )

        assignment.full_clean()
        assignment.save()

    application.status = AffiliationApplication.Status.APPROVED
    application.reviewed_by = reviewer
    application.reviewed_at = timezone.now()
    application.decision_note = decision_note

    application.full_clean()
    application.save(
        update_fields=[
            "status",
            "reviewed_by",
            "reviewed_at",
            "decision_note",
            "updated_at",
        ]
    )

    return application, affiliation, year_group


@transaction.atomic
def decline_affiliation_application(
    application,
    reviewer,
    decision_note,
):
    """
    Decline an application awaiting review.
    """
    application = _lock_application(application)

    if application.status not in {
        AffiliationApplication.Status.SUBMITTED,
        AffiliationApplication.Status.UNDER_REVIEW,
    }:
        raise ValidationError(
            "Only submitted or under-review applications can be declined."
        )

    if not decision_note or not decision_note.strip():
        raise ValidationError(
            "A decision note is required when declining an application."
        )

    application.status = AffiliationApplication.Status.DECLINED
    application.reviewed_by = reviewer
    application.reviewed_at = timezone.now()
    application.decision_note = decision_note.strip()

    application.full_clean()
    application.save(
        update_fields=[
            "status",
            "reviewed_by",
            "reviewed_at",
            "decision_note",
            "updated_at",
        ]
    )

    return application


@transaction.atomic
def withdraw_affiliation_application(application):
    """
    Withdraw an application on behalf of its applicant.
    """
    application = _lock_application(application)

    if application.status not in {
        AffiliationApplication.Status.DRAFT,
        AffiliationApplication.Status.SUBMITTED,
    }:
        raise ValidationError(
            "Only draft or submitted applications can be withdrawn."
        )

    application.status = AffiliationApplication.Status.WITHDRAWN

    application.full_clean()
    application.save(
        update_fields=[
            "status",
            "updated_at",
        ]
    )

    return application


@transaction.atomic
def repair_approved_affiliation_application(application, reviewer):
    """
    Restore missing membership records for an approved application.

    Existing active affiliations and current Year Group assignments
    are preserved.
    """
    application = _lock_application(application)

    if application.status != AffiliationApplication.Status.APPROVED:
        raise ValidationError(
            "Only approved applications can be repaired."
        )

    affiliation_type = application.requested_affiliation

    affiliation = Affiliation.objects.filter(
        profile=application.profile,
        affiliation_type=affiliation_type,
        is_active=True,
    ).first()

    affiliation_created = False
    assignment_created = False

    if affiliation is None:

        affiliation = Affiliation(
            profile=application.profile,
            affiliation_type=affiliation_type,
            campus=_get_affiliation_campus(application),
            is_active=True,
            start_date=(
                application.reviewed_at.date()
                if application.reviewed_at
                else timezone.localdate()
            ),
            notes=f"Recovered from approved application #{application.pk}.",
        )

        affiliation.full_clean()
        affiliation.save()

        affiliation_created = True

    if affiliation_type == Affiliation.Type.STUDENT:

        current_assignment = (
            YearGroupAssignment.objects
            .select_for_update()
            .filter(
                profile=application.profile,
                is_current=True,
            )
            .first()
        )

        if current_assignment is None:

            if application.requested_year_group is None:
                raise ValidationError(
                    "This approved student application has no requested "
                    "Year Group. Assign one before repairing it."
                )

            assignment = YearGroupAssignment(
                profile=application.profile,
                year_group=application.requested_year_group,
                assigned_by=application.reviewed_by or reviewer,
                effective_from=(
                    application.reviewed_at.date()
                    if application.reviewed_at
                    else timezone.localdate()
                ),
                is_current=True,
                reason=f"Recovered from approved application #{application.pk}.",
            )

            assignment.full_clean()
            assignment.save()

            assignment_created = True

    return affiliation_created, assignment_created