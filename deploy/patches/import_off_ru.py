"""
Import only Russian products from Open Food Facts.
Patches Language queryset to return only Russian before calling the built-in command.
"""
import django, os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'wger.settings')
django.setup()

from unittest.mock import patch
from wger.core.models import Language

ru_qs = Language.objects.filter(short_name='ru')
print(f'Will import products for: {list(ru_qs.values_list("short_name", flat=True))}')

with patch.object(Language.objects, 'all', return_value=ru_qs):
    from django.core.management import call_command
    call_command(
        'import-off-products',
        jsonl=True,
        set_mode='update',
        folder='/tmp/off_dump',
        verbosity=1,
    )
