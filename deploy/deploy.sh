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
# data.json belongs to the server once it is there (update.sh writes it daily): sent only the first time
rsync -az --delete --exclude '.*' --exclude data.json rack assets "$DEPLOY_HOST:$DIR/site/"
ssh "$DEPLOY_HOST" "test -f $DIR/site/rack/data.json" || rsync -az rack/data.json "$DEPLOY_HOST:$DIR/site/rack/"
# some files are owner-only here; the web server runs as another user
ssh "$DEPLOY_HOST" "chmod -R u=rwX,go=rX $DIR/site"
rsync -az deploy/compose.yml deploy/nginx.conf "$DEPLOY_HOST:$DIR/"
ssh "$DEPLOY_HOST" "cd $DIR && docker compose up -d --force-recreate"
# the daily data update: its own copy of the scripts, and three cron runs (a new day qualifies at 00:00 UTC;
# the later ones are retries). Other cron lines are kept.
ssh "$DEPLOY_HOST" "mkdir -p $DIR/pipeline"
# the monitor's ping address (optional, secret: sent over stdin, readable only by the owner there)
: "${HEALTHCHECK_URL:=$(sed -n 's/^HEALTHCHECK_URL=//p' .env 2>/dev/null)}"
[ -z "$HEALTHCHECK_URL" ] || printf 'HEALTHCHECK_URL=%s\n' "$HEALTHCHECK_URL" | ssh "$DEPLOY_HOST" "umask 077; cat > $DIR/pipeline/.env"
rsync -az update_day.py pack_data.py filter_gdelt.py fetch_gkg_counts.py deploy/update.sh "$DEPLOY_HOST:$DIR/pipeline/"
ssh "$DEPLOY_HOST" 'p=$HOME/apps/conflictron/pipeline; old=$(crontab -l 2>/dev/null || true); printf "%s\n" "$old" > $p/crontab.bak
{ printf "%s\n" "$old" | grep -v "conflictron/pipeline/update.sh"; echo "20 2,8,14 * * * $p/update.sh >> $p/update.log 2>&1"; } | crontab -'
