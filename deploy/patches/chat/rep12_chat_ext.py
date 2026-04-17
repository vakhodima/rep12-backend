"""Training-log comments: lightweight chat between trainer and client on
a specific workout-log entry. Backed by raw SQL (rep12_log_comment) so
we dont need a wger migration."""
import json
from django.contrib.auth.decorators import login_required
from django.db import connection
from django.http import JsonResponse, HttpResponseForbidden
from django.views.decorators.http import require_POST


def _user_can_see_log(user, workoutlog_id):
    """Owner always ok; trainer ok if the log's owner is in same gym."""
    with connection.cursor() as c:
        c.execute('SELECT user_id FROM manager_workoutlog WHERE id=%s', [workoutlog_id])
        row = c.fetchone()
        if not row:
            return False
        log_user_id = row[0]
    if log_user_id == user.id:
        return True
    if not user.has_perm('gym.gym_trainer'):
        return False
    gym = getattr(getattr(user, 'userprofile', None), 'gym', None)
    if not gym:
        return False
    from django.contrib.auth.models import User
    try:
        target = User.objects.select_related('userprofile').get(pk=log_user_id)
    except User.DoesNotExist:
        return False
    return target.userprofile.gym_id == gym.pk


@login_required
def list_comments(request, log_id):
    if not _user_can_see_log(request.user, log_id):
        return HttpResponseForbidden()
    with connection.cursor() as c:
        c.execute('''
            SELECT c.id, c.text, c.created, u.id, u.username,
                   COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), u.username) AS name
              FROM rep12_log_comment c JOIN auth_user u ON u.id = c.user_id
             WHERE c.workoutlog_id=%s ORDER BY c.created ASC''', [log_id])
        items = [{
            'id': r[0], 'text': r[1], 'created': r[2].isoformat() if r[2] else None,
            'user_id': r[3], 'username': r[4], 'name': r[5],
            'is_me': r[3] == request.user.id,
        } for r in c.fetchall()]
    return JsonResponse({'results': items})


@login_required
@require_POST
def post_comment(request, log_id):
    if not _user_can_see_log(request.user, log_id):
        return HttpResponseForbidden()
    try:
        data = json.loads(request.body.decode('utf-8'))
    except Exception:
        return JsonResponse({'error': 'bad json'}, status=400)
    text = (data.get('text') or '').strip()
    if not text:
        return JsonResponse({'error': 'empty'}, status=400)
    if len(text) > 2000:
        text = text[:2000]
    with connection.cursor() as c:
        c.execute(
            'INSERT INTO rep12_log_comment (workoutlog_id, user_id, text) VALUES (%s, %s, %s) RETURNING id, created',
            [log_id, request.user.id, text]
        )
        cid, created = c.fetchone()
        # find the other party (log owner or any trainer) to notify
        c.execute('SELECT user_id FROM manager_workoutlog WHERE id=%s', [log_id])
        owner_id = c.fetchone()[0]
    # Notify the counterparty with a push
    try:
        from wger.core.views.push import send_push
        from django.contrib.auth.models import User
        target_id = owner_id if owner_id != request.user.id else None
        if target_id:
            target = User.objects.get(pk=target_id)
            author = request.user.get_full_name() or request.user.username
            send_push(target, author + ' оставил(а) комментарий', text[:80], '/ru/dashboard')
    except Exception:
        pass
    return JsonResponse({'id': cid, 'created': created.isoformat() if created else None})


@login_required
def recent_logs_with_comments(request):
    """Last 10 workoutlogs for the current user, with comment counts."""
    with connection.cursor() as c:
        c.execute('''
            SELECT l.id, l.date, l.weight, l.repetitions, l.exercise_id,
                   COALESCE(cc.cnt, 0)
              FROM manager_workoutlog l
              LEFT JOIN (SELECT workoutlog_id, COUNT(*) cnt FROM rep12_log_comment GROUP BY workoutlog_id) cc
                ON cc.workoutlog_id = l.id
             WHERE l.user_id = %s
             ORDER BY l.date DESC NULLS LAST, l.id DESC
             LIMIT 10''', [request.user.id])
        items = [{
            'id': r[0], 'date': r[1].isoformat() if r[1] else None,
            'weight': float(r[2]) if r[2] is not None else None,
            'repetitions': float(r[3]) if r[3] is not None else None,
            'exercise': r[4], 'comments': r[5],
        } for r in c.fetchall()]
    return JsonResponse({'results': items})
