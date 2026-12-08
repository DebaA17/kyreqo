from django.db import migrations
from apps.common.encryption import encrypt_variables_list


def encrypt_existing_environments(apps, schema_editor):
    Environment = apps.get_model('environments', 'Environment')
    for env in Environment.objects.all():
        encrypted = encrypt_variables_list(env.variables)
        if encrypted != env.variables:
            env.variables = encrypted
            env.save(update_fields=['variables'])


class Migration(migrations.Migration):

    dependencies = [
        ('environments', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(encrypt_existing_environments, migrations.RunPython.noop),
    ]
