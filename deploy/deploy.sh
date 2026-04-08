#!/usr/bin/env bash
set -euo pipefail

# Rep12 deployment script for Timeweb VPS (Ubuntu 22.04)
# Run as root on fresh VPS

DOMAIN="rep12.ru"
EMAIL="admin@rep12.ru"
APP_DIR="/opt/rep12"

echo "=== Rep12 Deployment ==="

# 1. System updates
echo "[1/7] System update..."
apt update && apt upgrade -y
apt install -y docker.io docker-compose-plugin git curl

# 2. Enable Docker
systemctl enable docker
systemctl start docker

# 3. Clone repo
echo "[2/7] Cloning repo..."
if [ -d "$APP_DIR" ]; then
    cd "$APP_DIR" && git pull
else
    git clone https://github.com/YOUR_USERNAME/rep12-backend.git "$APP_DIR"
fi
cd "$APP_DIR/deploy"

# 4. Setup env
echo "[3/7] Setting up environment..."
if [ ! -f .env ]; then
    cp .env.example .env
    # Generate secret key
    SECRET=$(python3 -c "import secrets; print(secrets.token_urlsafe(50))")
    sed -i "s|change-me-to-random-50-char-string|$SECRET|" .env
    echo "IMPORTANT: Edit .env and set passwords before continuing!"
    echo "  nano $APP_DIR/deploy/.env"
    exit 1
fi

# 5. Initial SSL (temporary self-signed for first nginx start)
echo "[4/7] Setting up SSL..."
CERT_DIR="/etc/letsencrypt/live/$DOMAIN"
if [ ! -f "$CERT_DIR/fullchain.pem" ]; then
    mkdir -p "$CERT_DIR"
    openssl req -x509 -nodes -days 1 -newkey rsa:2048 \
        -keyout "$CERT_DIR/privkey.pem" \
        -out "$CERT_DIR/fullchain.pem" \
        -subj "/CN=$DOMAIN"
fi

# 6. Start services
echo "[5/7] Starting services..."
docker compose up -d --build

# 7. Get real SSL certificate
echo "[6/7] Getting Let's Encrypt certificate..."
sleep 10  # wait for nginx to start
docker compose run --rm certbot certonly \
    --webroot -w /var/www/certbot \
    --email "$EMAIL" --agree-tos --no-eff-email \
    -d "$DOMAIN" -d "www.$DOMAIN"

# Reload nginx with real cert
docker compose exec nginx nginx -s reload

echo "[7/7] Done!"
echo ""
echo "Rep12 is running at https://$DOMAIN"
echo ""
echo "Next steps:"
echo "  1. Point DNS A record for $DOMAIN to this server's IP"
echo "  2. Edit .env if not done yet"
echo "  3. docker compose logs -f  (watch logs)"
