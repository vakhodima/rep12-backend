"""REP12 push extensions: test endpoint + daily reminder command hook.

Copied by entrypoint to /home/wger/src/wger/core/views/rep12_push_ext.py
and exposed via a URL patch that appends one path() into core/urls.py.
"""
import json, datetime
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from django.utils import timezone
from wger.core.views.push import send_push


@login_required
@require_POST
def test_push(request):
    send_push(request.user, 'REP12', 'Тест уведомлений — работает!', '/ru/dashboard')
    return JsonResponse({'ok': True})


@login_required
def daily_reminder(request):
    """Manual trigger for today's reminders. Loops over users with a routine
    that has a non-rest day scheduled for today and sends one reminder each."""
    from wger.manager.models import Routine
    from datetime import date
    today = date.today()
    count = 0
    for routine in Routine.objects.filter(start__lte=today, end__gte=today):
        try:
            seq = routine.date_sequence
        except Exception:
            continue
        for entry in seq:
            if entry.date == today and entry.day and not entry.day.is_rest:
                send_push(
                    routine.user,
                    'Сегодня тренировка',
                    'План на сегодня: ' + (entry.day.name or 'тренировка'),
                    '/ru/dashboard',
                )
                count += 1
                break
    return JsonResponse({'ok': True, 'sent': count})
