#!/bin/sh
# Upload rack/ and assets/ (nothing else) and (re)start the web container.
# DEPLOY_HOST = an ssh host with Docker, from the environment or the git-ignored .env.
set -eu
cd "$(dirname "$0")/.."
: "${DEPLOY_HOST:=$(sed -n 's/^DEPLOY_HOST=//p' .env 2>/dev/null)}"
[ -n "$DEPLOY_HOST" ] || { echo "set DEPLOY_HOST (env or .env)"; exit 1; }
[ -f rack/data.json ] || { echo "rack/data.json is missing: run python3 update_day.py"; exit 1; }
DIR=apps/conflictron
ssh "$DEPLOY_HOST" "mkdir -p $DIR/site && (docker network inspect edge_conflictron >/dev/null 2>&1 || docker network create edge_conflictron >/dev/null)"
rsync -az --delete --delete-excluded --exclude '.*' rack assets "$DEPLOY_HOST:$DIR/site/"
# some files are owner-only here; the web server runs as another user
ssh "$DEPLOY_HOST" "chmod -R u=rwX,go=rX $DIR/site"
rsync -az deploy/compose.yml deploy/nginx.conf "$DEPLOY_HOST:$DIR/"
ssh "$DEPLOY_HOST" "cd $DIR && docker compose up -d && docker compose exec -T web nginx -s reload"
