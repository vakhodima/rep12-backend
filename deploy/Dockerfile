#
# REP12 — Docker image
#
FROM wger/server:latest

LABEL org.opencontainers.image.title="REP12"
LABEL org.opencontainers.image.description="REP12 — fitness platform for trainers and clients"

USER root
COPY deploy/entrypoint-rep12.sh /home/wger/entrypoint.sh
RUN chmod +x /home/wger/entrypoint.sh

USER wger
RUN pip3 install --break-system-packages --user livekit-api

CMD ["/home/wger/entrypoint.sh"]
