"""REP12 exercise detail page — replaces upstream-removed view.html.

Uses ExerciseInfoSerializer instead of ORM directly so the template stays
decoupled from internal model field renames.
"""
from django.http import Http404
from django.shortcuts import render
from wger.exercises.models import Exercise
from wger.exercises.api.serializers import ExerciseInfoSerializer

RU_LANG_ID = 5
EN_LANG_ID = 2


def exercise_detail_view(request, pk, slug=None):
    try:
        exercise = Exercise.objects.get(pk=pk)
    except Exercise.DoesNotExist:
        raise Http404
    info = ExerciseInfoSerializer(exercise, context={'request': request}).data

    by_lang = {t['language']: t for t in info.get('translations', [])}
    tr = by_lang.get(RU_LANG_ID) or by_lang.get(EN_LANG_ID)
    if not tr and info.get('translations'):
        tr = info['translations'][0]
    if not tr:
        tr = {'name': '', 'description': ''}

    main_image = None
    for img in info.get('images', []):
        if img.get('is_main'):
            main_image = img.get('image'); break
    if not main_image and info.get('images'):
        main_image = info['images'][0].get('image')

    return render(request, 'exercise/rep12_detail.html', {
        'info': info,
        'tr': tr,
        'main_image': main_image,
    })
