#!/bin/bash
# REP12 entrypoint

echo "[rep12] Starting REP12 platform..."


# ---- REP12: apply patches from bind-mount /opt/rep12/patches ----
PATCHES=/opt/rep12/patches
if [ -d "$PATCHES" ]; then
    echo "[rep12] Applying patches from $PATCHES ..."
    # CSS overrides
    if [ -f "$PATCHES/rep12-overrides.css" ]; then
        cp "$PATCHES/rep12-overrides.css" /home/wger/src/wger/core/static/css/rep12-overrides.css
    fi
    if [ -f "$PATCHES/landing_page.css" ]; then
        cp "$PATCHES/landing_page.css" /home/wger/src/wger/core/static/css/landing_page.css
    fi
    # React main.js (day form labels, CUSTOM prefix drop, etc.)
    if [ -f "$PATCHES/react_main.js" ]; then
        cp "$PATCHES/react_main.js" /home/wger/src/node_modules/@wger-project/react-components/build/main.js 2>/dev/null || true
    fi
    # REP12 overlay script (bottom-sheet with exercise details, etc.)
    if [ -f "$PATCHES/rep12-enhancements.js" ]; then
        mkdir -p /home/wger/src/wger/core/static/js
        cp "$PATCHES/rep12-enhancements.js" /home/wger/src/wger/core/static/js/rep12-enhancements.js
    fi
    if [ -f "$PATCHES/rep12-workout.js" ]; then
        mkdir -p /home/wger/src/wger/core/static/js
        cp "$PATCHES/rep12-workout.js" /home/wger/src/wger/core/static/js/rep12-workout.js
    fi
    if [ -f "$PATCHES/rep12-lightbox.js" ]; then
        mkdir -p /home/wger/src/wger/core/static/js
        cp "$PATCHES/rep12-lightbox.js" /home/wger/src/wger/core/static/js/rep12-lightbox.js
    fi
    # Landing page (features.html) + screens SVGs
    if [ -f "$PATCHES/features.html" ]; then
        cp "$PATCHES/features.html" /home/wger/src/wger/software/templates/features.html
    fi
    for s in screens-1.svg screens-2.svg screens-3.svg; do
        if [ -f "$PATCHES/$s" ]; then
            cp "$PATCHES/$s" /home/wger/src/wger/software/static/images/$s
        fi
    done
    # React i18n RU strings (fixes 'недели' -> 'нед.' and other terms)
    if [ -f "$PATCHES/react_ru_translation.json" ]; then
        mkdir -p /home/wger/src/node_modules/@wger-project/react-components/build/locales/ru
        cp "$PATCHES/react_ru_translation.json" /home/wger/src/node_modules/@wger-project/react-components/build/locales/ru/translation.json
    fi
    # Base page template with rep12-enhancements.js injected
    if [ -f "$PATCHES/template.html" ]; then
        cp "$PATCHES/template.html" /home/wger/src/wger/core/templates/template.html
    fi
    # --- REP12 exercise detail page (replaces removed wger view.html) ---
    if [ -f "$PATCHES/exercise_view/rep12_exercise_detail.py" ]; then
        cp "$PATCHES/exercise_view/rep12_exercise_detail.py" /home/wger/src/wger/exercises/views/rep12_exercise_detail.py
    fi
    if [ -f "$PATCHES/exercise_view/rep12_detail.html" ]; then
        mkdir -p /home/wger/src/wger/exercises/templates/exercise
        cp "$PATCHES/exercise_view/rep12_detail.html" /home/wger/src/wger/exercises/templates/exercise/rep12_detail.html
    fi
    EX_URLS=/home/wger/src/wger/exercises/urls.py
    if ! grep -q 'rep12_exercise_detail' "$EX_URLS"; then
        python3 - <<'PYINNER'
p = '/home/wger/src/wger/exercises/urls.py'
s = open(p).read()
if 'rep12_exercise_detail' not in s:
    s = s.replace(
        'from wger.core.views.react import ReactView',
        'from wger.core.views.react import ReactView\nfrom wger.exercises.views import rep12_exercise_detail',
    )
    old_a = "    path(\n        '<int:pk>/view',\n        ReactView.as_view(),\n        name='view',\n    ),"
    new_a = "    path(\n        '<int:pk>/view',\n        rep12_exercise_detail.exercise_detail_view,\n        name='view',\n    ),"
    old_b = "    path(\n        '<int:pk>/view/<slug:slug>',\n        ReactView.as_view(),\n        name='view',\n    ),"
    new_b = "    path(\n        '<int:pk>/view/<slug:slug>',\n        rep12_exercise_detail.exercise_detail_view,\n        name='view',\n    ),"
    s = s.replace(old_a, new_a, 1).replace(old_b, new_b, 1)
    open(p, 'w').write(s)
    print('ex-urls patched')
PYINNER
    fi

    echo "[rep12] Patches applied."
fi

# Bootstrap the application
wger bootstrap --no-process-static

# Collect static files
if [[ "$DJANGO_DEBUG" == "False" && "${DJANGO_COLLECTSTATIC_ON_STARTUP:-True}" == "True" ]]; then
    if [ "$DJANGO_CLEAR_STATIC_FIRST" == "False" ]; then
        clear_static=""
    else
        clear_static="--clear"
    fi
    echo "[rep12] Running collectstatic..."
    python3 manage.py collectstatic --no-input $clear_static
fi

# Cleanup unused static files to save ~270MB
echo "[rep12] Cleaning unused static files..."
STATIC=/home/wger/static
for d in js-packages metadata svgs js otfs sprites assetTemplates scss less; do
    rm -rf "$STATIC/fontawesomefree/$d" 2>/dev/null
done
for d in "$STATIC/node/bootstrap/scss" "$STATIC/node/bootstrap/js/src" "$STATIC/node/jquery/src" "$STATIC/node/@popperjs/core/lib" "$STATIC/node/@popperjs/core/src"; do
    rm -rf "$d" 2>/dev/null
done
rm -rf "$STATIC/drf_spectacular_sidecar" 2>/dev/null
# Remove source maps and unneeded bootstrap variants
find "$STATIC" -name "*.map" -delete 2>/dev/null
find "$STATIC/node/bootstrap/dist/css" ! -name "bootstrap.min.css" -name "*.css" -delete 2>/dev/null
find "$STATIC/node/bootstrap/dist/js" ! -name "bootstrap.bundle.min.js" -name "*.js" -delete 2>/dev/null
rm -rf "$STATIC/node/jquery/dist/jquery.slim*" "$STATIC/node/jquery/external" 2>/dev/null
rm -rf "$STATIC/node/bootstrap/js" 2>/dev/null
echo "[rep12] Static cleanup done"

# Copy patched static files (CSS overrides)
echo "[rep12] Running collectstatic for patched files..."
if [ -f /home/wger/src/wger/core/static/css/rep12-overrides.css ]; then
    cp /home/wger/src/wger/core/static/css/rep12-overrides.css /home/wger/static/css/ 2>/dev/null || true
fi
if [ -f /home/wger/src/wger/core/static/css/landing_page.css ]; then
    cp /home/wger/src/wger/core/static/css/landing_page.css /home/wger/static/css/ 2>/dev/null || true
fi

# Copy sw.js to static root
if [ -f /home/wger/src/wger/core/static/sw.js ]; then
    cp /home/wger/src/wger/core/static/sw.js /home/wger/static/sw.js 2>/dev/null || true
    echo "[rep12] sw.js copied to static root"
fi

# Install pywebpush for push notifications
pip install pywebpush --break-system-packages --quiet 2>/dev/null || true

# Database migrations
if [[ "$DJANGO_PERFORM_MIGRATIONS" == "True" ]]; then
    echo "[rep12] Performing database migrations..."
    python3 manage.py migrate
fi

# Sync exercises
if [[ "$SYNC_EXERCISES_ON_STARTUP" == "True" ]]; then
    echo "[rep12] Synchronizing exercises..."
    python3 manage.py sync-exercises
fi

# Download exercise images
if [[ "$DOWNLOAD_EXERCISE_IMAGES_ON_STARTUP" == "True" ]]; then
    echo "[rep12] Downloading exercise images..."
    python3 manage.py download-exercise-images
fi

# Download exercise videos
if [[ "$DOWNLOAD_EXERCISE_VIDEOS_ON_STARTUP" == "True" ]]; then
    echo "[rep12] Downloading exercise videos..."
    python3 manage.py download-exercise-videos
fi

# Load online fixtures
if [[ "$LOAD_ONLINE_FIXTURES_ON_STARTUP" == "True" ]]; then
    echo "[rep12] Loading online fixtures..."
    wger load-online-fixtures
fi

# Set the site URL
python3 manage.py set-site-url

# Run the server
PORT="${WGER_PORT:-8000}"
if [[ "$WGER_USE_GUNICORN" == "True" ]]; then
    echo "[rep12] Starting gunicorn on port $PORT..."
    gunicorn wger.wsgi:application --preload --workers 2 --bind 0.0.0.0:$PORT
else
    echo "[rep12] Starting dev server on port $PORT..."
    python3 manage.py runserver 0.0.0.0:$PORT
fi
    # --- REP12 push extensions ---
    if [ -f "$PATCHES/push/rep12_push_ext.py" ]; then
        cp "$PATCHES/push/rep12_push_ext.py" /home/wger/src/wger/core/views/rep12_push_ext.py
        # Register the routes by appending once (idempotent)
        URLS=/home/wger/src/wger/core/urls.py
        if ! grep -q 'rep12_push_ext' "$URLS"; then
            python3 -c "
import re
p='/home/wger/src/wger/core/urls.py'
s=open(p).read()
if 'rep12_push_ext' not in s:
    s=s.replace('from wger.core.views import push as push_views',
                'from wger.core.views import push as push_views\nfrom wger.core.views import rep12_push_ext as rep12_push_ext')
    s=s.replace(
        "path('api/v2/push/unsubscribe/', push_views.unsubscribe, name='push-unsubscribe'),",
        "path('api/v2/push/unsubscribe/', push_views.unsubscribe, name='push-unsubscribe'),\n    path('api/v2/push/test/', rep12_push_ext.test_push, name='push-test'),\n    path('api/v2/push/daily-reminder/', rep12_push_ext.daily_reminder, name='push-daily'),"
    )
    open(p,'w').write(s)
"
        fi
    fi
    # --- REP12 livekit self-host + call.py patch ---
    if [ -f "$PATCHES/livekit-client.umd.js" ]; then
        mkdir -p /home/wger/src/wger/core/static/js
        cp "$PATCHES/livekit-client.umd.js" /home/wger/src/wger/core/static/js/livekit-client.umd.js
    fi
    if [ -f "$PATCHES/call.py" ]; then
        cp "$PATCHES/call.py" /home/wger/src/wger/core/views/call.py
    fi
    # CSP bypass / self-host: swap unpkg livekit URL in template (idempotent)
    sed -i 's|https://unpkg.com/livekit-client@2/dist/livekit-client.umd.js|/static/js/livekit-client.umd.js|g' /home/wger/src/wger/core/templates/call_room.html 2>/dev/null || true
    # --- REP12 assign-routine templates (L1-F4) ---
    if [ -d "$PATCHES/templates" ]; then
        for f in "$PATCHES/templates/"*.html; do
            [ -f "$f" ] && cp "$f" /home/wger/src/wger/core/templates/
        done
    fi
    # --- REP12 chat on training logs (L2-F1) ---
    if [ -f "$PATCHES/chat/rep12_chat_ext.py" ]; then
        cp "$PATCHES/chat/rep12_chat_ext.py" /home/wger/src/wger/core/views/rep12_chat_ext.py
    fi
    if [ -f "$PATCHES/chat/rep12_chat_schema.sql" ]; then
        python3 -c "
import django, os; os.environ.setdefault('DJANGO_SETTINGS_MODULE','wger.settings'); django.setup()
from django.db import connection
sql=open('$PATCHES/chat/rep12_chat_schema.sql').read()
with connection.cursor() as c:
    for stmt in [s for s in sql.split(';') if s.strip()]:
        c.execute(stmt)
" 2>/dev/null || true
    fi
    URLS=/home/wger/src/wger/core/urls.py
    if ! grep -q 'rep12_chat_ext' "$URLS"; then
        python3 -c "
p='/home/wger/src/wger/core/urls.py'
s=open(p).read()
if 'rep12_chat_ext' not in s:
    s=s.replace('from wger.core.views import rep12_push_ext',
                'from wger.core.views import rep12_push_ext\nfrom wger.core.views import rep12_chat_ext')
    s=s.replace("path('api/v2/push/daily-reminder/', rep12_push_ext.daily_reminder, name='push-daily'),",
        "path('api/v2/push/daily-reminder/', rep12_push_ext.daily_reminder, name='push-daily'),\n    path('api/v2/log/<int:log_id>/comments/', rep12_chat_ext.list_comments, name='log-comments'),\n    path('api/v2/log/<int:log_id>/comment/', rep12_chat_ext.post_comment, name='log-comment-post'),\n    path('api/v2/log/recent/', rep12_chat_ext.recent_logs_with_comments, name='log-recent'),")
    open(p,'w').write(s)
"
    fi

