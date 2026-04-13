#!/bin/bash
# Collect static files with patched CSS/JS
echo '[rep12] Running collectstatic for patched files...'
cd /home/wger/src
python3 manage.py collectstatic --noinput 2>&1 | tail -1
echo '[rep12] Static files updated.'
# Run original entrypoint
exec /home/wger/entrypoint.sh
