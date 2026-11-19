#!/usr/bin/env bash
# Restore test of the internal store (docs/operations.md, "Backup and restore").
#
#   scripts/restore-test.sh [DUMP]
#
# Without DUMP: starts a throwaway PostgreSQL, migrates it, writes fixture rows through the service (a source with a
# credential, a dashboard with two versions, a widget run in the audit log), takes a custom-format pg_dump, restores it
# into a new empty database, serves that database with the same SECRET_KEY and checks it, then serves it with another
# SECRET_KEY and checks that the credential is refused without leaking anything.
# With DUMP (a custom-format dump of a Paneloom store): only restores it, migrates it and checks /readyz.
#
# Needs: docker, node 24, jq, curl, and the built backend (`pnpm build`). Set PANELOOM_CLI to another cli.js to test
# another build. Set RESTORE_TEST_KEEP_DUMP to a path to keep the dump it made (used by scripts/test-restore-test.sh).
# It removes only the containers it started (names with its own unique prefix) and its temporary directory.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$here/.."
cli="${PANELOOM_CLI:-$root/packages/backend/dist/cli.js}"
given="${1:-}"
id="paneloom-restore-$$-$RANDOM"
pg="$id-pg"
postgres_image="postgres:18-alpine@sha256:10a5c69a83035ab5239f5620d708520e8b28f5aa1f2b20143e6024532edadfb5"
tmp="$(mktemp -d)"
token="restore-test-token-0123456789"
key1="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
key2="fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210"
src_pw="restore-src-reader-test-only"
pids=()

cleanup() {
  for p in "${pids[@]:-}"; do [ -n "$p" ] && kill "$p" >/dev/null 2>&1 || true; done
  # every container of this run has the unique prefix $id; -v removes its anonymous volume too
  docker ps -aq --filter "name=$id" | xargs docker rm -f -v >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT

fail() {
  echo "restore test FAILED: $1" >&2
  exit 1
}
pass() { echo "ok  $1"; }

[ -f "$cli" ] || fail "the backend is not built ($cli); run pnpm build"
if [ -n "$given" ]; then
  [ -f "$given" ] || fail "the dump $given does not exist"
  [ -s "$given" ] || fail "the dump $given is empty"
fi
command -v jq >/dev/null || fail "jq is required"

psql_() { docker exec -i "$pg" psql -U paneloom -v ON_ERROR_STOP=1 -q "$@"; }
free_port() { node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }

docker run -d --rm --name "$pg" -p 127.0.0.1::5432 \
  -e POSTGRES_USER=paneloom -e POSTGRES_PASSWORD=restore-test-password -e POSTGRES_DB=paneloom \
  "$postgres_image" >/dev/null || fail "start postgres"
ready=""
for _ in $(seq 1 60); do
  if docker exec "$pg" pg_isready -U paneloom -d paneloom >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ -n "$ready" ] || fail "postgres did not become ready"
sleep 2
pgport="$(docker port "$pg" 5432/tcp | head -n1 | sed 's/.*://')"
[ -n "$pgport" ] || fail "published postgres port"
db_url() { echo "postgres://paneloom:restore-test-password@127.0.0.1:$pgport/$1"; }

# env for one service process; $1 database, $2 port, $3 secret key
serve() {
  DATABASE_URL="$(db_url "$1")" PORT="$2" AUTH_TOKEN="$token" SECRET_KEY="$3" OLLAMA_HOST=http://127.0.0.1:9 OLLAMA_MODEL=m \
    RATE_LIMIT_REQUESTS=0 RATE_LIMIT_MODEL=0 RATE_LIMIT_AUTH_FAILURES=0 \
    node "$cli" serve >"$tmp/serve-$2.log" 2>&1 &
  pids+=("$!")
  last_pid=$!
}
migrate() {
  DATABASE_URL="$(db_url "$1")" SECRET_KEY="$key1" AUTH_TOKEN="$token" node "$cli" migrate >"$tmp/migrate.log" 2>&1 || { cat "$tmp/migrate.log" >&2; return 1; }
}
wait_ready() {
  for _ in $(seq 1 40); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "http://127.0.0.1:$1/readyz" || true)" = "200" ] && return 0
    sleep 0.5
  done
  return 1
}
api() { # port, method, path [, json body]; body to $tmp/b, prints the status
  local port="$1" method="$2" path="$3"
  if [ -n "${4:-}" ]; then
    curl -s -o "$tmp/b" -w '%{http_code}' --max-time 30 -X "$method" -H "Authorization: Bearer $token" -H 'Content-Type: application/json' --data "$4" "http://127.0.0.1:$port$path" || true
  else
    curl -s -o "$tmp/b" -w '%{http_code}' --max-time 30 -X "$method" -H "Authorization: Bearer $token" "http://127.0.0.1:$port$path" || true
  fi
}
expect() { [ "$1" = "$2" ] || { [ -f "$tmp/b" ] && head -c 300 "$tmp/b" >&2; echo >&2; fail "$3 (got $1, wanted $2)"; }; pass "$3"; }
stop() { kill "$1" >/dev/null 2>&1 || true; wait "$1" 2>/dev/null || true; }

dump="$tmp/store.dump"
if [ -z "$given" ]; then
  # the source database the fixture source points at: schema crm, table leads, a read-only role
  psql_ -d postgres -c "CREATE DATABASE fixture_src" -c "CREATE ROLE fixture_reader LOGIN PASSWORD '$src_pw'" || fail "create the source database"
  psql_ -d fixture_src <<SQL || fail "fill the source database"
CREATE SCHEMA crm;
CREATE TABLE crm.leads (id integer PRIMARY KEY, name text, stage text, amount numeric, created_at timestamptz, closed boolean);
INSERT INTO crm.leads SELECT g, 'sample ' || g, (ARRAY['new','qualified','won','lost'])[1 + g % 4], g * 10,
  timestamptz '2026-01-15' + (g * interval '9 days'), g % 5 = 0 FROM generate_series(1, 30) g;
GRANT USAGE ON SCHEMA crm TO fixture_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA crm TO fixture_reader;
SQL

  migrate paneloom || fail "migrate the original store"
  p1="$(free_port)"
  serve paneloom "$p1" "$key1"
  pid1="$last_pid"
  wait_ready "$p1" || { cat "$tmp/serve-$p1.log" >&2; fail "the original service did not become ready"; }

  src_url="postgres://fixture_reader:$src_pw@127.0.0.1:$pgport/fixture_src"
  expect "$(api "$p1" POST /api/v1/sources "$(jq -n --arg url "$src_url" '{key:"crm",name:"CRM",type:"postgres",url:$url,schema:"crm"}')")" 201 "fixture source written"
  source_id="$(jq -r .id "$tmp/b")"
  dash="$(jq -c . "$root/packages/catalog/fixtures/v2/crm-overview.json")"
  expect "$(api "$p1" POST /api/v1/dashboards "$(jq -n --argjson d "$dash" --arg s "$source_id" '{sourceId:$s,dashboard:$d}')")" 201 "fixture dashboard written"
  dash_id="$(jq -r .id "$tmp/b")"
  expect "$(api "$p1" PUT "/api/v1/dashboards/$dash_id" "$(jq -n --argjson d "$dash" '{baseVersion:1,dashboard:($d + {title:"Restore test, second version"})}')")" 200 "second version saved"
  widget="$(jq -r '.widgets[0].id' <<<"$dash")"
  expect "$(api "$p1" POST "/api/v1/dashboards/$dash_id/widgets/$widget/run")" 200 "widget run (audit entry)"
  api "$p1" GET "/api/v1/dashboards/$dash_id" >/dev/null && jq -S . "$tmp/b" >"$tmp/want-dashboard.json"
  api "$p1" GET "/api/v1/dashboards/$dash_id/versions" >/dev/null && jq -S . "$tmp/b" >"$tmp/want-versions.json"
  [ "$(jq '.versions | length' "$tmp/want-versions.json")" = "2" ] || fail "the original dashboard has no two versions"
  stop "$pid1"

  docker exec "$pg" pg_dump -U paneloom -Fc paneloom >"$dump" || fail "pg_dump"
  [ -s "$dump" ] || fail "the dump is empty"
  pass "dump taken"
  [ -z "${RESTORE_TEST_KEEP_DUMP:-}" ] || cp "$dump" "$RESTORE_TEST_KEEP_DUMP"
else
  cp "$given" "$dump"
fi

# restore into a new, empty database; --clean is never used
psql_ -d postgres -c "CREATE DATABASE paneloom_restored" || fail "create the new database"
docker exec -i "$pg" pg_restore -U paneloom --exit-on-error --no-owner -d paneloom_restored <"$dump" >"$tmp/restore.log" 2>&1 \
  || { head -n 5 "$tmp/restore.log" >&2; fail "pg_restore"; }
pass "dump restored into a new database"
migrate paneloom_restored || fail "migrate the restored store"
pass "paneloom migrate on the restored store"

p2="$(free_port)"
serve paneloom_restored "$p2" "$key1"
pid2="$last_pid"
wait_ready "$p2" || { cat "$tmp/serve-$p2.log" >&2; fail "/readyz did not answer 200 on the restored store"; }
pass "/readyz answers 200 on the restored store"

if [ -z "$given" ]; then
  expect "$(api "$p2" GET "/api/v1/dashboards/$dash_id")" 200 "the dashboard reads back"
  jq -S . "$tmp/b" | diff -q - "$tmp/want-dashboard.json" >/dev/null || fail "the dashboard differs after the restore"
  expect "$(api "$p2" GET "/api/v1/dashboards/$dash_id/versions")" 200 "the versions read back"
  jq -S . "$tmp/b" | diff -q - "$tmp/want-versions.json" >/dev/null || fail "the versions differ after the restore"
  pass "dashboard and versions are equal to the original"
  expect "$(api "$p2" GET /api/v1/sources)" 200 "the sources list"
  [ "$(jq -r --arg id "$source_id" '[.sources[] | select(.id == $id and .key == "crm")] | length' "$tmp/b")" = "1" ] || fail "the source is not listed"
  expect "$(api "$p2" GET "/api/v1/sources/$source_id/schema")" 200 "the stored credential decrypts and the source answers"
  expect "$(api "$p2" GET "/api/v1/runs?limit=50")" 200 "the audit entries list"
  [ "$(jq -r '[.runs[] | select(.kind == "run" and .status == "ok")] | length' "$tmp/b")" -ge 1 ] || fail "the audit entry is missing"
  pass "the audit entry is listed"
  stop "$pid2"

  # the same store with another SECRET_KEY: it starts, the credential is refused, nothing leaks
  p3="$(free_port)"
  serve paneloom_restored "$p3" "$key2"
  pid3="$last_pid"
  wait_ready "$p3" || fail "the service with another key did not start"
  expect "$(api "$p3" GET "/api/v1/sources/$source_id/schema")" 500 "another SECRET_KEY: the credential is refused (expected)"
  [ "$(jq -r .error "$tmp/b")" = "internal_error" ] || fail "another key: the error is not internal_error"
  if grep -qF -e "$key1" -e "$key2" -e "$src_pw" -e "$token" "$tmp/b" "$tmp/serve-$p3.log"; then fail "a key, credential or token is in the answer or the log"; fi
  pass "no key, credential or token in the answer or the log"
  stop "$pid3"
else
  stop "$pid2"
fi

echo "restore test passed"
