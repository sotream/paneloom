#!/usr/bin/env bash
# Smoke test of the Compose quick start (deploy/compose.yaml) as its own project. It calls no model.
# It removes only what the project `paneloom-smoke` made: `docker compose -p paneloom-smoke down -v`.
set -euo pipefail

cd "$(dirname "$0")/.."
project="paneloom-smoke"
compose=(docker compose -p "$project" -f deploy/compose.yaml)
token="${PANELOOM_AUTH_TOKEN:-paneloom-dev-only-token}"
sandbox_writer_pw="${PANELOOM_SANDBOX_WRITER_PASSWORD:-sandbox-writer-dev-only}"
sandbox_reader_pw="${PANELOOM_SANDBOX_READER_PASSWORD:-sandbox-reader-dev-only}"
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

echo "compose smoke test passed"
