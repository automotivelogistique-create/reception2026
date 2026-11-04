#!/bin/sh
# Entrypoint frontend - substitution variables nginx

set -e

# Variables par défaut
export BACKEND_HOST=${BACKEND_HOST:-backend}
export BACKEND_PORT=${BACKEND_PORT:-8000}
export PREP_BACKEND_HOST=${PREP_BACKEND_HOST:-prep-backend}
export PREP_BACKEND_PORT=${PREP_BACKEND_PORT:-3025}

echo "Configuring nginx with:"
echo "  BACKEND_HOST=$BACKEND_HOST"
echo "  BACKEND_PORT=$BACKEND_PORT"
echo "  PREP_BACKEND_HOST=$PREP_BACKEND_HOST"
echo "  PREP_BACKEND_PORT=$PREP_BACKEND_PORT"

# Substitution des variables dans le template nginx
envsubst '\$BACKEND_HOST \$BACKEND_PORT \$PREP_BACKEND_HOST \$PREP_BACKEND_PORT' \
  < /etc/nginx/templates/default.conf.template \
  > /etc/nginx/conf.d/default.conf

echo "Nginx configuration generated:"
cat /etc/nginx/conf.d/default.conf

exec "$@"