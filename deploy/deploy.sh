#!/bin/sh
# Upload rack/ and assets/ (nothing else) and (re)start the web container.
# DEPLOY_HOST = an ssh host with Docker, from the environment or the git-ignored .env; "local" = this machine
# (the GitHub Actions runner on the web host, whose checkout has no assets/, data.json or .env: what is there stays).
set -eu
cd "$(dirname "$0")/.."
: "${DEPLOY_HOST:=$(sed -n 's/^DEPLOY_HOST=//p' .env 2>/dev/null)}"
[ -n "$DEPLOY_HOST" ] || { echo "set DEPLOY_HOST (env or .env)"; exit 1; }
DIR=apps/conflictron
if [ "$DEPLOY_HOST" = local ]; then
  run() { (cd "$HOME" && sh -c "$1"); }
  DEST="$HOME/$DIR"
else
  run() { ssh "$DEPLOY_HOST" "$1"; }
  DEST="$DEPLOY_HOST:$DIR"
fi
[ -f rack/data.json ] || run "test -f $DIR/site/rack/data.json" || { echo "rack/data.json is missing: run python3 update_day.py"; exit 1; }
SRC=rack; [ ! -d assets ] || SRC="rack assets"
run "mkdir -p $DIR/site && (docker network inspect edge_conflictron >/dev/null 2>&1 || docker network create edge_conflictron >/dev/null)"
# data.json belongs to the server once it is there (update.sh writes it daily): sent only the first time
rsync -az --delete --exclude '.*' --exclude data.json $SRC "$DEST/site/"
run "test -f $DIR/site/rack/data.json" || rsync -az rack/data.json "$DEST/site/rack/"
# some files are owner-only here; the web server runs as another user
run "chmod -R u=rwX,go=rX $DIR/site"
rsync -az deploy/compose.yml deploy/nginx.conf "$DEST/"
run "cd $DIR && docker compose up -d --force-recreate"
# the daily data update: its own copy of the scripts, and three cron runs (a new day qualifies at 00:00 UTC;
# the later ones are retries). Other cron lines are kept.
run "mkdir -p $DIR/pipeline"
# the monitor's ping address (optional, secret: sent over stdin, readable only by the owner there)
: "${HEALTHCHECK_URL:=$(sed -n 's/^HEALTHCHECK_URL=//p' .env 2>/dev/null)}"
[ -z "$HEALTHCHECK_URL" ] || printf 'HEALTHCHECK_URL=%s\n' "$HEALTHCHECK_URL" | run "umask 077; cat > $DIR/pipeline/.env"
rsync -az update_day.py pack_data.py filter_gdelt.py fetch_gkg_counts.py deploy/update.sh "$DEST/pipeline/"
run 'p=$HOME/apps/conflictron/pipeline; old=$(crontab -l 2>/dev/null || true); printf "%s\n" "$old" > $p/crontab.bak
{ printf "%s\n" "$old" | grep -v "conflictron/pipeline/update.sh"; echo "20 2,8,14 * * * $p/update.sh >> $p/update.log 2>&1"; } | crontab -'
