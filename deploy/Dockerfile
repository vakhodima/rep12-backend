#
# REP12 — Docker image
#
FROM wger/server:latest

LABEL org.opencontainers.image.title="REP12"
LABEL org.opencontainers.image.description="REP12 — fitness platform for trainers and clients"

USER root
COPY deploy/entrypoint-rep12.sh /home/wger/entrypoint.sh
RUN chmod +x /home/wger/entrypoint.sh

# Overlay REP12 customizations on top of base wger
COPY repo/ /home/wger/src/
RUN chown -R wger:wger /home/wger/src/

USER wger
RUN pip3 install --break-system-packages --user livekit-api django-ratelimit

CMD ["/home/wger/entrypoint.sh"]
