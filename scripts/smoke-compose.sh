#!/usr/bin/env bash
# Smoke test of the Compose quick start (deploy/compose.yaml) as its own project. It calls no model.
# It removes only what the project `paneloom-smoke` made: `docker compose -p paneloom-smoke down -v`.
set -euo pipefail

cd "$(dirname "$0")/.."
project="paneloom-smoke"
compose=(docker compose -p "$project" -f deploy/compose.yaml)
# Compose requires all five (no default, and the service refuses placeholders): generated for this run, never printed
export PANELOOM_AUTH_TOKEN="${PANELOOM_AUTH_TOKEN:-$(openssl rand -hex 32)}"
export PANELOOM_SECRET_KEY="${PANELOOM_SECRET_KEY:-$(openssl rand -hex 32)}"
token="$PANELOOM_AUTH_TOKEN"
export PANELOOM_DB_PASSWORD="${PANELOOM_DB_PASSWORD:-$(openssl rand -hex 16)}"
export PANELOOM_SANDBOX_WRITER_PASSWORD="${PANELOOM_SANDBOX_WRITER_PASSWORD:-$(openssl rand -hex 16)}"
export PANELOOM_SANDBOX_READER_PASSWORD="${PANELOOM_SANDBOX_READER_PASSWORD:-$(openssl rand -hex 16)}"
sandbox_writer_pw="$PANELOOM_SANDBOX_WRITER_PASSWORD"
sandbox_reader_pw="$PANELOOM_SANDBOX_READER_PASSWORD"
tmp="$(mktemp -d)"

cleanup() {
  "${compose[@]}" down -v >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT

fail() {
  echo "compose smoke test FAILED: $1" >&2
  exit 1
}
pass() { echo "ok  $1"; }

# a fresh volume, so the postgres init script runs
"${compose[@]}" down -v >/dev/null 2>&1 || true
"${compose[@]}" up -d --build --wait >/dev/null || { "${compose[@]}" logs --no-color --tail 40 >&2 || true; fail "docker compose up"; }

addr="$("${compose[@]}" port app 8080)"
port="${addr##*:}"
[ -n "$port" ] || fail "published port"
base="http://127.0.0.1:$port"
# prints the status code of a request; the response headers go to $tmp/h, the body to $tmp/b
req() { curl -s -D "$tmp/h" -o "$tmp/b" -w '%{http_code}' --max-time 20 "$@" || true; }
expect() { [ "$1" = "$2" ] || fail "$3 (got $1, wanted $2)"; pass "$3"; }

expect "$(req "$base/readyz")" 200 "GET /readyz"
expect "$(req "$base/")" 200 "GET /"
grep -qi '^content-security-policy:' "$tmp/h" || fail "GET / has no content-security-policy"
pass "content-security-policy on /"
expect "$(req -H "Authorization: Bearer $token" "$base/api/v1/session")" 200 "session with the token"
expect "$(req "$base/api/v1/session")" 401 "session without the token"
expect "$(req -H "Host: rebind.attacker.example:$port" -H "Authorization: Bearer $token" "$base/api/v1/session")" 421 "a foreign Host is refused even with the token"
expect "$(req -H "Host: rebind.attacker.example:$port" "$base/readyz")" 200 "the probes ignore the Host"

printf 'name,amount\nalpha,1\nbeta,2\n' > "$tmp/smoke.csv"
code="$(req -X POST -H "Authorization: Bearer $token" -H 'Content-Type: text/csv' -H 'x-paneloom-filename: smoke.csv' \
  --data-binary "@$tmp/smoke.csv" "$base/api/v1/sources/csv?key=smoke&name=smoke")"
expect "$code" 201 "CSV upload"
id="$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' "$tmp/b" | head -n1)"
[ -n "$id" ] || fail "no source id in the upload answer"
expect "$(req -H "Authorization: Bearer $token" "$base/api/v1/sources/$id/schema")" 200 "schema of the CSV source"
grep -q '"smoke"' "$tmp/b" || fail "the schema does not list the table smoke"
pass "the schema lists the table"
expect "$(req -X DELETE -H "Authorization: Bearer $token" "$base/api/v1/sources/$id")" 204 "delete the CSV source"

# the sandbox roles: the reader cannot write, neither role reaches the application database
psql_as() { # role password database sql
  "${compose[@]}" exec -T -e PGPASSWORD="$2" postgres psql -h postgres -U "$1" -d "$3" -v ON_ERROR_STOP=1 -tAc "$4"
}
if psql_as paneloom_sandbox_reader "$sandbox_reader_pw" paneloom_sandbox "CREATE TABLE public.nope (x int)" >/dev/null 2>&1; then
  fail "the sandbox reader can create a table"
fi
pass "the sandbox reader cannot create"
for role in "paneloom_sandbox_writer $sandbox_writer_pw" "paneloom_sandbox_reader $sandbox_reader_pw"; do
  # shellcheck disable=SC2086
  set -- $role
  if psql_as "$1" "$2" paneloom "SELECT 1" >/dev/null 2>&1; then fail "$1 can connect to the application database"; fi
done
pass "neither sandbox role reaches the application database"

# the running application container is hardened and only published on loopback; the database is not published
app_id="$("${compose[@]}" ps -q app)"
pg_id="$("${compose[@]}" ps -q postgres)"
inspect() { docker inspect --format "$2" "$1"; }
[ "$(inspect "$app_id" '{{.HostConfig.ReadonlyRootfs}}')" = "true" ] || fail "the app root filesystem is not read-only"
[ "$(inspect "$app_id" '{{json .HostConfig.CapDrop}}')" = '["ALL"]' ] || fail "the app does not drop all capabilities"
inspect "$app_id" '{{json .HostConfig.SecurityOpt}}' | grep -q 'no-new-privileges' || fail "the app lacks no-new-privileges"
[ "$(inspect "$app_id" '{{.Config.User}}')" = "65532:65532" ] || fail "the app does not run as 65532:65532"
[ "$(inspect "$app_id" '{{range $p, $b := .NetworkSettings.Ports}}{{range $b}}{{.HostIp}} {{end}}{{end}}')" = "127.0.0.1 " ] || fail "the app is published on something other than 127.0.0.1"
[ "$(inspect "$pg_id" '{{range $p, $b := .NetworkSettings.Ports}}{{range $b}}x{{end}}{{end}}')" = "" ] || fail "postgres is published on the host"
pass "the app is hardened and published on loopback only; postgres is not published"

# data survives down and up (without -v)
printf 'name,amount\ngamma,3\n' > "$tmp/keep.csv"
expect "$(req -X POST -H "Authorization: Bearer $token" -H 'Content-Type: text/csv' -H 'x-paneloom-filename: keep.csv' \
  --data-binary "@$tmp/keep.csv" "$base/api/v1/sources/csv?key=keep&name=keep")" 201 "CSV upload before down"
keep_id="$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' "$tmp/b" | head -n1)"
[ -n "$keep_id" ] || fail "no source id in the upload answer"
# keep: no -v, the test is that the data survives down and up; the cleanup runs down -v
"${compose[@]}" down >/dev/null || fail "docker compose down"
"${compose[@]}" up -d --wait >/dev/null || fail "docker compose up after down"
addr="$("${compose[@]}" port app 8080)"
base="http://127.0.0.1:${addr##*:}"
expect "$(req -H "Authorization: Bearer $token" "$base/api/v1/sources")" 200 "list sources after down and up"
grep -q "$keep_id" "$tmp/b" || fail "the source did not survive down and up"
pass "data survives down and up"
expect "$(req -X DELETE -H "Authorization: Bearer $token" "$base/api/v1/sources/$keep_id")" 204 "delete the kept source"

# compose stop returns within stop_grace_period and the app exits 0
grace="$(docker compose -p "$project" -f deploy/compose.yaml config --format json | jq -r '.services.app.stop_grace_period' | sed 's/s$//')"
start="$(date +%s)"
"${compose[@]}" stop app >/dev/null || fail "docker compose stop"
elapsed=$(( $(date +%s) - start ))
[ "$elapsed" -le $(( grace + 5 )) ] || fail "stop took ${elapsed}s, the grace period is ${grace}s"
[ "$(inspect "$("${compose[@]}" ps -aq app)" '{{.State.ExitCode}}')" = "0" ] || fail "the app did not exit 0 on stop"
pass "compose stop returns within the grace period and the app exits 0"

echo "compose smoke test passed"
