from django.db import models
from apps.workspaces.models import Workspace
from apps.common.encryption import encrypt_variables_list

class Environment(models.Model):
    workspace = models.ForeignKey(
        Workspace,
        on_delete=models.CASCADE,
        related_name='environments'
    )
    name = models.CharField(max_length=255)
    variables = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        unique_together = ('workspace', 'name')

    def save(self, *args, **kwargs):
        self.variables = encrypt_variables_list(self.variables)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.workspace.name})"
