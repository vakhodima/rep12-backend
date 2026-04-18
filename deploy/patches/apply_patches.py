"""Apply /tmp/patches.json to the DB.
- Translation.name (lang RU=5) ← ru_name
- Translation.description (lang RU=5) ← ru_desc
- Exercise.muscles ← muscles
- Exercise.muscles_secondary ← muscles_secondary

Run inside container:
  docker compose exec web python3 manage.py shell < /opt/rep12/patches/apply_patches.py
"""
import json
from wger.exercises.models import Exercise, Translation, Muscle

RU = 5
P = json.load(open('/opt/rep12/patches/patches.json'))

stats = {'name': 0, 'desc': 0, 'main': 0, 'sec': 0, 'no_ex': 0, 'no_tr': 0}

# Pre-load muscles into a dict
ms = {m.id: m for m in Muscle.objects.all()}

for pid_str, patch in P.items():
    pid = int(pid_str)
    try:
        ex = Exercise.objects.get(pk=pid)
    except Exercise.DoesNotExist:
        stats['no_ex'] += 1
        continue

    if 'muscles' in patch:
        ex.muscles.set([ms[i] for i in patch['muscles'] if i in ms])
        stats['main'] += 1
    if 'muscles_secondary' in patch:
        ex.muscles_secondary.set([ms[i] for i in patch['muscles_secondary'] if i in ms])
        stats['sec'] += 1

    if 'ru_name' in patch or 'ru_desc' in patch:
        tr = Translation.objects.filter(exercise_id=pid, language_id=RU).first()
        if not tr:
            stats['no_tr'] += 1
        else:
            if 'ru_name' in patch:
                tr.name = patch['ru_name']
                stats['name'] += 1
            if 'ru_desc' in patch:
                tr.description = patch['ru_desc']
                stats['desc'] += 1
            tr.save()

# Clear cache so changes show on website
from django.core.cache import cache
cache.clear()

print('APPLIED:')
for k, v in stats.items():
    print(f'  {k}: {v}')
print(f'Total patches: {len(P)}')
