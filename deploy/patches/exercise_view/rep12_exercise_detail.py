"""REP12 exercise detail page — replaces upstream-removed view.html.

Uses ExerciseInfoSerializer instead of ORM directly so the template stays
decoupled from internal model field renames.
"""
from django.http import Http404
from django.shortcuts import render
from django.urls import reverse
from wger.exercises.models import Exercise
from wger.exercises.api.serializers import ExerciseInfoSerializer

RU_LANG_ID = 5
EN_LANG_ID = 2


def _pick_translation(translations):
    by_lang = {t['language']: t for t in translations}
    return by_lang.get(RU_LANG_ID) or by_lang.get(EN_LANG_ID) or (translations[0] if translations else None)


def _ru_name(translations, fallback=''):
    tr = _pick_translation(translations)
    return tr['name'] if tr else fallback


def exercise_detail_view(request, pk, slug=None):
    try:
        exercise = Exercise.objects.get(pk=pk)
    except Exercise.DoesNotExist:
        raise Http404
    info = ExerciseInfoSerializer(exercise, context={'request': request}).data

    tr = _pick_translation(info.get('translations', []) or []) or {'name': '', 'description': '', 'aliases': []}

    # Aliases: prefer RU translation aliases, but also collect alternate-language
    # names to show as "also known as".
    alt_names = []
    for t in info.get('translations', []) or []:
        if t.get('language') == tr.get('language'):
            for a in t.get('aliases', []) or []:
                alt_names.append({'text': a.get('alias', ''), 'kind': 'alias'})
        else:
            if t.get('name') and t['name'] != tr.get('name'):
                lang_label = {1: 'DE', 2: 'EN', 4: 'ES'}.get(t.get('language'), '·')
                alt_names.append({'text': t['name'], 'kind': lang_label})
    # Dedup by text
    seen = set(); alt_unique = []
    for a in alt_names:
        if a['text'] and a['text'] not in seen:
            seen.add(a['text']); alt_unique.append(a)

    main_image = None
    other_images = []
    for img in info.get('images', []) or []:
        if img.get('is_main') and not main_image:
            main_image = img
        else:
            other_images.append(img)
    if not main_image and info.get('images'):
        main_image = info['images'][0]
        other_images = info['images'][1:]

    # Variations — sibling exercises in the same variations group.
    variations = []
    var_id = info.get('variations')
    if var_id:
        siblings = Exercise.objects.filter(variations_id=var_id).exclude(pk=exercise.pk)[:8]
        for sib in siblings:
            sib_info = ExerciseInfoSerializer(sib, context={'request': request}).data
            sib_main = next((i for i in (sib_info.get('images') or []) if i.get('is_main')),
                            (sib_info.get('images') or [None])[0])
            variations.append({
                'id': sib.pk,
                'name': _ru_name(sib_info.get('translations', []) or [], f'#{sib.pk}'),
                'image': sib_main['image'] if sib_main else None,
                'url': reverse('exercise:exercise:view', kwargs={'pk': sib.pk}),
            })

    # Split muscles by side for anatomy diagram
    muscles_main = info.get('muscles', []) or []
    muscles_sec = info.get('muscles_secondary', []) or []
    front_main = [m for m in muscles_main if m.get('is_front')]
    back_main = [m for m in muscles_main if not m.get('is_front')]
    front_sec = [m for m in muscles_sec if m.get('is_front')]
    back_sec = [m for m in muscles_sec if not m.get('is_front')]

    return render(request, 'exercise/rep12_detail.html', {
        'info': info,
        'tr': tr,
        'main_image': main_image,
        'other_images': other_images,
        'alt_names': alt_unique,
        'variations': variations,
        'front_main': front_main, 'back_main': back_main,
        'front_sec': front_sec, 'back_sec': back_sec,
        'has_anatomy': bool(muscles_main or muscles_sec),
    })
