#
# REP12 — Docker image
# Based on wger server with REP12 branding and patches
#
FROM wger/server:latest

LABEL org.opencontainers.image.title="REP12"
LABEL org.opencontainers.image.description="REP12 — fitness platform for trainers and clients"
LABEL org.opencontainers.image.vendor="REP12"

USER root

# Copy custom entrypoint
COPY deploy/entrypoint-rep12.sh /home/wger/entrypoint.sh
RUN chmod +x /home/wger/entrypoint.sh

USER wger

CMD ["/home/wger/entrypoint.sh"]
