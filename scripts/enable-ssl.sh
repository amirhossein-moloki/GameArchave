#!/usr/bin/env bash
set -euo pipefail

DOMAIN="${1:-gamerack.ir}"
EMAIL="${2:-}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [[ -z "$EMAIL" ]]; then
  echo "Usage: $0 <domain> <email>"
  exit 1
fi

cd "$PROJECT_DIR"
mkdir -p certbot/www certbot/conf

docker run --rm \
  -v "$PROJECT_DIR/certbot/www:/var/www/certbot" \
  -v "$PROJECT_DIR/certbot/conf:/etc/letsencrypt" \
  certbot/certbot certonly \
  --webroot -w /var/www/certbot \
  -d "$DOMAIN" -d "www.$DOMAIN" \
  --email "$EMAIL" \
  --agree-tos --no-eff-email --non-interactive

sed "s/__DOMAIN__/$DOMAIN/g" nginx/nginx.ssl.conf.template > nginx/nginx.conf
docker compose exec -T nginx nginx -t
docker compose exec -T nginx nginx -s reload

echo "SSL enabled for $DOMAIN (and www.$DOMAIN)."
echo "Add to crontab for auto-renewal:"
echo "0 3 * * * docker run --rm -v $PROJECT_DIR/certbot/www:/var/www/certbot -v $PROJECT_DIR/certbot/conf:/etc/letsencrypt certbot/certbot renew --quiet && docker compose -f $PROJECT_DIR/docker-compose.yml exec -T nginx nginx -s reload"
