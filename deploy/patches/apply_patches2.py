"""Apply /opt/rep12/patches/patches2.json — second pass."""
import json
from wger.exercises.models import Exercise, Translation, Muscle

RU = 5
P = json.load(open('/opt/rep12/patches/patches2.json'))

stats = {'name': 0, 'desc': 0, 'main': 0, 'sec': 0, 'no_ex': 0, 'no_tr_created': 0}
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
            # Create new RU translation (case for #2420)
            from wger.core.models import Language
            lang = Language.objects.get(pk=RU)
            tr = Translation.objects.create(
                exercise=ex,
                language=lang,
                name=patch.get('ru_name', ''),
                description=patch.get('ru_desc', ''),
            )
            stats['no_tr_created'] += 1
            if 'ru_name' in patch: stats['name'] += 1
            if 'ru_desc' in patch: stats['desc'] += 1
        else:
            if 'ru_name' in patch:
                tr.name = patch['ru_name']
                stats['name'] += 1
            if 'ru_desc' in patch:
                tr.description = patch['ru_desc']
                stats['desc'] += 1
            tr.save()

from django.core.cache import cache
cache.clear()

print('APPLIED (patch2):')
for k, v in stats.items():
    print('  {}: {}'.format(k, v))
print('Total patches: {}'.format(len(P)))
