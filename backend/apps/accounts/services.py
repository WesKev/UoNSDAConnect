from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import (
    Affiliation,
    AffiliationApplication,
    YearGroupAssignment,
)

from apps.accounts.audit_models import (
    AffiliationApplicationAuditEvent,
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


def _record_application_event(
    application,
    actor,
    action,
    previous_status,
    new_status,
    reason="",
    details=None,
):
    return AffiliationApplicationAuditEvent.objects.create(
        application=application,
        actor=actor,
        action=action,
        previous_status=previous_status,
        new_status=new_status,
        reason=reason or "",
        details=details or {},
    )


@transaction.atomic
def mark_affiliation_application_under_review(application, reviewer):
    application = _lock_application(application)

    if application.status != AffiliationApplication.Status.SUBMITTED:
        raise ValidationError(
            "Only submitted applications can be moved under review."
        )

    previous_status = application.status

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

    _record_application_event(
        application=application,
        actor=reviewer,
        action=AffiliationApplicationAuditEvent.Action.UNDER_REVIEW,
        previous_status=previous_status,
        new_status=application.status,
    )

    return application


@transaction.atomic
def approve_affiliation_application(
    application,
    reviewer,
    year_group=None,
    decision_note="",
):
    application = _lock_application(application)

    if application.status not in {
        AffiliationApplication.Status.SUBMITTED,
        AffiliationApplication.Status.UNDER_REVIEW,
    }:
        raise ValidationError(
            "This application is no longer awaiting a decision."
        )

    previous_status = application.status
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

    _record_application_event(
        application=application,
        actor=reviewer,
        action=AffiliationApplicationAuditEvent.Action.APPROVED,
        previous_status=previous_status,
        new_status=application.status,
        reason=decision_note,
        details={
            "affiliation_id": affiliation.pk,
            "affiliation_type": affiliation_type,
            "year_group": (
                year_group.name if year_group else None
            ),
        },
    )

    return application, affiliation, year_group


@transaction.atomic
def decline_affiliation_application(
    application,
    reviewer,
    decision_note,
):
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

    previous_status = application.status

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

    _record_application_event(
        application=application,
        actor=reviewer,
        action=AffiliationApplicationAuditEvent.Action.DECLINED,
        previous_status=previous_status,
        new_status=application.status,
        reason=decision_note.strip(),
    )

    return application


@transaction.atomic
def withdraw_affiliation_application(application):
    application = _lock_application(application)

    if application.status not in {
        AffiliationApplication.Status.DRAFT,
        AffiliationApplication.Status.SUBMITTED,
    }:
        raise ValidationError(
            "Only draft or submitted applications can be withdrawn."
        )

    previous_status = application.status

    application.status = AffiliationApplication.Status.WITHDRAWN

    application.full_clean()
    application.save(
        update_fields=[
            "status",
            "updated_at",
        ]
    )

    _record_application_event(
        application=application,
        actor=application.profile.user,
        action=AffiliationApplicationAuditEvent.Action.WITHDRAWN,
        previous_status=previous_status,
        new_status=application.status,
    )

    return application


@transaction.atomic
def repair_approved_affiliation_application(application, reviewer):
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

    if affiliation_created or assignment_created:
        _record_application_event(
            application=application,
            actor=reviewer,
            action=AffiliationApplicationAuditEvent.Action.REPAIRED,
            previous_status=application.status,
            new_status=application.status,
            details={
                "affiliation_created": affiliation_created,
                "year_group_assignment_created": assignment_created,
                "affiliation_id": affiliation.pk,
            },
        )

    return affiliation_created, assignment_created