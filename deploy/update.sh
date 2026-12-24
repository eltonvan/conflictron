#!/bin/sh
# Runs on the web host from cron (installed by deploy.sh): the GDELT day before yesterday -> data.json of the site.
# Safe to run again: update_day.py skips files it already has. On any failure the site keeps its old data.
set -eu
cd "$(dirname "$0")"
exec 9>.lock; flock -n 9 || exit 0
echo "=== $(date -u +%FT%TZ)"
# the project's 24-hour delay: a day is shown only once its last hour is at least a day old, so the day before yesterday (UTC)
python3 update_day.py "$(date -u -d '2 days ago' +%Y%m%d)"
python3 -c 'import json; d=json.load(open("rack/data.json")); assert len(d["core"])>100 and len(d["density"])==1440, "data looks empty"; print("data of", d["date"], "-", len(d["core"]), "events")'
# swapped in one step, so a visitor never gets half a file
install -m 644 rack/data.json ../site/rack/.data.json.new
mv ../site/rack/.data.json.new ../site/rack/data.json
find data -type f -mtime +7 -delete
# reached only when everything above worked: tell the monitor. It alerts when these pings stop.
HEALTHCHECK_URL=$(sed -n 's/^HEALTHCHECK_URL=//p' .env 2>/dev/null || true)
[ -z "$HEALTHCHECK_URL" ] || curl -fsS -m 20 --retry 3 -o /dev/null "$HEALTHCHECK_URL" || echo "health ping failed"
