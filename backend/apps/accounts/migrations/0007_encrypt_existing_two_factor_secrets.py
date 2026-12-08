from django.db import migrations
from apps.common.encryption import encrypt_value


def encrypt_existing_secrets(apps, schema_editor):
    CustomUser = apps.get_model('accounts', 'CustomUser')
    for user in CustomUser.objects.all():
        if user.two_factor_secret:
            encrypted = encrypt_value(user.two_factor_secret)
            if encrypted != user.two_factor_secret:
                user.two_factor_secret = encrypted
                user.save(update_fields=['two_factor_secret'])


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0006_alter_customuser_two_factor_secret'),
    ]

    operations = [
        migrations.RunPython(encrypt_existing_secrets, migrations.RunPython.noop),
    ]
