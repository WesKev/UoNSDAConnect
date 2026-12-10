from django.db import migrations


STUDY_CAMPUS_NAMES = {
    "MAIN": "UoN Main Campus",
    "KNH": "UoN Medical School",
    "CRM": "UoN Chiromo Campus",
    "PUEA": "PUEA Campus",
    "KSC": "UoN Kenya Science Campus",
    "PKL": "UoN Parklands Campus",
    "UKC": "UoN Upper Kabete Campus",
    "LKC": "UoN Lower Kabete Campus",
    "KKY": "UoN Kikuyu Campus",
}


def populate_study_campus_names(apps, schema_editor):
    Campus = apps.get_model("church", "Campus")

    for code, study_name in STUDY_CAMPUS_NAMES.items():
        Campus.objects.filter(code=code).update(
            study_campus_name=study_name
        )


def reverse_study_campus_names(apps, schema_editor):
    Campus = apps.get_model("church", "Campus")
    Campus.objects.all().update(study_campus_name="")


class Migration(migrations.Migration):

    dependencies = [
        ("church", "0003_campus_study_campus_name"),
    ]

    operations = [
        migrations.RunPython(
            populate_study_campus_names,
            reverse_study_campus_names,
        ),
    ]
