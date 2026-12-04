#!/bin/sh
# Run on Rose as the existing unprivileged app owner. No inbound deployment endpoint.
set -eu
cd "$(dirname "$0")/.."
root=$PWD
token="$HOME/.config/opportunity-radar/github-read-token"
# This script also serves as git's noninteractive credential helper.
case "${1:-}" in
  Username*) printf '%s\n' x-access-token; exit;;
  Password*) cat "$token"; exit;;
esac
[ -s "$token" ] || { echo "Deployment not enabled: read-only GitHub credential missing"; exit 0; }
[ "$(stat -c %a "$token")" = 600 ] || { echo "Credential must have mode 600"; exit 1; }
mkdir -p data
exec 8>data/deploy.lock
flock -n 8 || exit 0
sha=$(/usr/bin/node scripts/deploy-check.mjs)
[ "$sha" != pending ] || { echo "CI not yet green"; exit 0; }
[ -z "$(git status --porcelain)" ] || { echo "Deployment skipped: working tree has changes"; exit 1; }
[ "$(cat data/deployed-sha 2>/dev/null || true)" != "$sha" ] || exit 0
GIT_ASKPASS="$root/scripts/deploy.sh" GIT_TERMINAL_PROMPT=0 git -c credential.helper= fetch --no-tags https://github.com/aradhana225746-a11y/opportunity-radar.git "$sha"
[ "$(git rev-parse FETCH_HEAD)" = "$sha" ]
if [ "$(git rev-parse HEAD^{tree})" = "$(git rev-parse "$sha^{tree}")" ]; then
 printf '%s\n' "$sha" > data/deployed-sha
 echo "Production source already matches CI-approved commit $sha"
 exit 0
fi
# Build without production credentials; do not touch the running app until build passes.
stage=$(mktemp -d "$root/data/release.XXXXXXXX")
previous=$(git rev-parse HEAD)
switched=0
cleanup(){
 rc=$?
 trap - EXIT
 if [ "$switched" = 1 ]; then
  echo "Deployment failed; restoring previous release"
  stop_web || { echo "Rollback could not stop web process; release retained at $stage"; exit 1; }
  git checkout --detach "$previous" || { echo "Rollback checkout failed"; exit 1; }
  if [ -d "$stage/old-next" ]; then rm -rf "$root/.next"; mv "$stage/old-next" "$root/.next"; fi
  if [ -d "$stage/old-modules" ]; then rm -rf "$root/node_modules"; mv "$stage/old-modules" "$root/node_modules"; fi
 fi
 rm -f data/deploying
 if [ "$switched" = 1 ]; then start_web; fi
 rm -rf "$stage"
 exit "$rc"
}
stop_web(){
 pid=$(ss -ltnp 'sport = :39128' | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | head -1)
 if [ -n "$pid" ]; then
  [ "$(readlink "/proc/$pid/cwd")" = "$root" ] || return 1
  kill "$pid"
 fi
 i=0
 while ! flock -n data/web.lock true; do i=$((i+1)); [ "$i" -lt 15 ] || return 1; sleep 1; done
}
start_web(){ nohup "$root/scripts/ensure-web.sh" >>"$root/data/ensure-web.log" 2>&1 </dev/null 8>&- 7>&- & }
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
git archive "$sha" | tar -x -C "$stage"
(cd "$stage" && npm ci --no-audit --no-fund && npm test && NEXT_TELEMETRY_DISABLED=1 npm run build)
# Coordinate with the discovery worker and five-minute web watchdog.
exec 7>data/discover.lock
flock -n 7 || { echo "Discovery in progress; deployment deferred"; exit 0; }
[ "$(/usr/bin/node scripts/deploy-check.mjs)" = "$sha" ] || { echo "Main changed; deployment deferred"; exit 0; }
touch data/deploying
switched=1
stop_web
git checkout --detach "$sha"
mv .next "$stage/old-next"
mv node_modules "$stage/old-modules"
mv "$stage/.next" .next
mv "$stage/node_modules" node_modules
rm -f data/deploying
start_web
i=0
until curl -fsS --max-time 3 -o /dev/null http://127.0.0.1:39128/ && curl -fsS --max-time 3 -H 'Content-Type: application/json' -d '{"all":true}' http://127.0.0.1:39128/api/opportunities | /usr/bin/node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{if(!Array.isArray(JSON.parse(s).items))process.exitCode=1})'; do
 i=$((i+1)); [ "$i" -lt 20 ] || exit 1; sleep 1
done
printf '%s\n' "$sha" > data/deployed-sha
switched=0
echo "Deployed $sha"
