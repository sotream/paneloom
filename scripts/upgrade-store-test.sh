#!/usr/bin/env bash
# Test of scripts/upgrade-store.sh on a real volume, as its own Compose project `paneloom-upgrade-test`.
#
#   scripts/upgrade-store-test.sh
#
# Builds an 18 store the way an install has one (the 18 image on the volume, deploy/postgres-init, rows written through
# the service), then checks: the refusal of the 19 stack, the refusals of the script, the upgrade and the data after it,
# the rollback to 18 and the cleanup of the 18 directory. It starts no model and builds no image: the service is the
# local build (`pnpm build`, packages/backend/dist/cli.js) and the Compose services started are `postgres` only.
# Pulls nothing: both PostgreSQL images (the new one of deploy/compose.yaml, the old one of upgrade-store.sh) must be local
# already; the CI job pulls them first.
# Removes only what it made: `docker compose -p paneloom-upgrade-test down -v`, the containers and volumes whose names
# start with the project, its temporary directory. It never runs `docker volume prune`.
# Needs: docker, node 26, jq, curl.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$here/.."
cli="${PANELOOM_CLI:-$root/packages/backend/dist/cli.js}"
project="paneloom-upgrade-test"
tmp="$(mktemp -d)"
pids=()

# generated for this run, never printed
rnd() { openssl rand -hex 12; }
export PANELOOM_AUTH_TOKEN PANELOOM_SECRET_KEY PANELOOM_DB_PASSWORD PANELOOM_SANDBOX_WRITER_PASSWORD PANELOOM_SANDBOX_READER_PASSWORD
PANELOOM_AUTH_TOKEN="$(openssl rand -hex 32)"
PANELOOM_SECRET_KEY="$(openssl rand -hex 32)"
PANELOOM_DB_PASSWORD="db-$(rnd)"
PANELOOM_SANDBOX_WRITER_PASSWORD="sw-$(rnd)"
PANELOOM_SANDBOX_READER_PASSWORD="sr-$(rnd)"
token="$PANELOOM_AUTH_TOKEN"
src_pw="src-$(rnd)"
secrets=("$PANELOOM_AUTH_TOKEN" "$PANELOOM_SECRET_KEY" "$PANELOOM_DB_PASSWORD" "$PANELOOM_SANDBOX_WRITER_PASSWORD" "$PANELOOM_SANDBOX_READER_PASSWORD" "$src_pw")

new_image="$(sed -n 's/^ *image: \(postgres:[^ ]*\)$/\1/p' "$root/deploy/compose.yaml" | head -n1)"
old_image="$(sed -n 's/^old_image="\(.*\)"$/\1/p' "$here/upgrade-store.sh")"
vol="${project}_pgdata"
vol_empty="${project}-empty_pgdata"
vol_has19="${project}-has19_pgdata"
seed="$project-seed18"
src="$project-src"

# a second Compose file that publishes the store on the loopback, so that the local service can reach it
pgport=""
override="$tmp/publish.yaml"
compose() { docker compose -p "$project" -f "$root/deploy/compose.yaml" -f "$override" "$@"; }

cleanup() {
  for p in "${pids[@]:-}"; do [ -n "$p" ] && kill "$p" >/dev/null 2>&1 || true; done
  compose down -v >/dev/null 2>&1 || true
  # only containers and volumes whose names start with this project
  docker ps -aq --filter "name=^${project}" | xargs docker rm -f -v >/dev/null 2>&1 || true
  for v in "$vol" "$vol_empty" "$vol_has19"; do docker volume rm "$v" >/dev/null 2>&1 || true; done
  rm -rf "$tmp"
}
trap cleanup EXIT

fail() {
  echo "upgrade store test FAILED: $1" >&2
  exit 1
}
pass() { echo "ok  $1"; }

[ -f "$cli" ] || fail "the backend is not built ($cli); run pnpm build"
for c in docker jq curl node openssl; do command -v "$c" >/dev/null || fail "$c is required"; done
[ -n "$new_image" ] && [ -n "$old_image" ] || fail "cannot read the image pins"
for i in "$new_image" "$old_image"; do
  docker image inspect "$i" >/dev/null 2>&1 || fail "the image $i is not local (this test pulls nothing)"
done
# a leftover of an earlier run of this project would be removed by the cleanup; anything else is somebody else's
[ -z "$(docker ps -aq --filter "name=^${project}")" ] || fail "containers named $project* exist already; remove them first"

free_port() { node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }
pgport="$(free_port)"
cat >"$override" <<EOF
services:
  postgres:
    ports:
      - "127.0.0.1:$pgport:5432"
EOF

# the hardening the postgres service has in deploy/compose.yaml
svc=(--cap-drop ALL --cap-add CHOWN --cap-add DAC_OVERRIDE --cap-add FOWNER --cap-add SETGID --cap-add SETUID
  --security-opt no-new-privileges)
# a throwaway container on a volume, as uid 70, for looking at it
look() { # volume, command words...
  local v="$1"; shift
  docker run --rm --user 70:70 --network none --read-only -v "$v:/var/lib/postgresql" --entrypoint sh "$new_image" -c "$*"
}
# names, sizes and modification times of every file below a directory
listing() { look "$1" "find /var/lib/postgresql/$2 -type f -exec stat -c '%n %s %Y' {} + | sort"; }
names() { look "$1" "find /var/lib/postgresql/$2 -type f | sort"; }

psql_() { docker exec -i "$1" psql -U paneloom -v ON_ERROR_STOP=1 -q "${@:2}"; }
wait_init() { # container: first the init script has run, then the real server answers
  local n=0
  until [[ "$(docker logs "$1" 2>&1)" == *"PostgreSQL init process complete"* ]]; do
    n=$((n + 1)); [ "$n" -le 120 ] || fail "$1 did not finish its init"; sleep 1
  done
  wait_pg "$1"
}
wait_pg() {
  local n=0
  until docker exec "$1" pg_isready -U paneloom -d paneloom >/dev/null 2>&1; do
    n=$((n + 1)); [ "$n" -le 120 ] || fail "$1 did not become ready"; sleep 1
  done
}
# the 18 server on the volume, published on the loopback port; `with18 stop` ends it
start18() { # volume; the passwords go in by name, so they are not on any command line
  local POSTGRES_PASSWORD="$PANELOOM_DB_PASSWORD" SANDBOX_WRITER_PASSWORD="$PANELOOM_SANDBOX_WRITER_PASSWORD" SANDBOX_READER_PASSWORD="$PANELOOM_SANDBOX_READER_PASSWORD"
  export POSTGRES_PASSWORD SANDBOX_WRITER_PASSWORD SANDBOX_READER_PASSWORD
  docker run -d --rm --name "$seed" "${svc[@]}" -p "127.0.0.1:$pgport:5432" -v "$1:/var/lib/postgresql" \
    -v "$root/deploy/postgres-init:/docker-entrypoint-initdb.d:ro" \
    -e POSTGRES_USER=paneloom -e POSTGRES_DB=paneloom -e POSTGRES_PASSWORD -e SANDBOX_WRITER_PASSWORD -e SANDBOX_READER_PASSWORD \
    "$old_image" postgres >/dev/null || fail "start the 18 server"
  wait_pg "$seed"
  sleep 1
}
stop18() { docker stop -t 60 "$seed" >/dev/null; }

# every row of every table of the sandbox, read with the reader role (its grants and password are part of the test)
csv_rows() { # container
  local t
  for t in $(docker exec "$1" psql -U paneloom -d paneloom_sandbox -Atc "SELECT quote_ident(table_schema)||'.'||quote_ident(table_name) FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY 1"); do
    PGPASSWORD="$PANELOOM_SANDBOX_READER_PASSWORD" docker exec -e PGPASSWORD "$1" psql -h 127.0.0.1 -U paneloom_sandbox_reader -d paneloom_sandbox -Atc "SELECT '$t', * FROM $t ORDER BY 2, 3" || return 1
  done
}

db_url() { echo "postgres://paneloom:$PANELOOM_DB_PASSWORD@127.0.0.1:$pgport/paneloom"; }
serve() { # port
  DATABASE_URL="$(db_url)" PORT="$1" AUTH_TOKEN="$token" SECRET_KEY="$PANELOOM_SECRET_KEY" OLLAMA_HOST=http://127.0.0.1:9 OLLAMA_MODEL=m \
    SANDBOX_WRITER_URL="postgres://paneloom_sandbox_writer:$PANELOOM_SANDBOX_WRITER_PASSWORD@127.0.0.1:$pgport/paneloom_sandbox" \
    SANDBOX_READER_URL="postgres://paneloom_sandbox_reader:$PANELOOM_SANDBOX_READER_PASSWORD@127.0.0.1:$pgport/paneloom_sandbox" \
    AUTO_MIGRATE=true RATE_LIMIT_REQUESTS=0 RATE_LIMIT_MODEL=0 RATE_LIMIT_AUTH_FAILURES=0 \
    node "$cli" serve >"$tmp/serve-$1.log" 2>&1 &
  pids+=("$!")
  last_pid=$!
  for _ in $(seq 1 80); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "http://127.0.0.1:$1/readyz" || true)" = "200" ] && return 0
    sleep 0.5
  done
  cat "$tmp/serve-$1.log" >&2
  fail "the service on $1 did not answer /readyz 200"
}
stop() { kill "$1" >/dev/null 2>&1 || true; wait "$1" 2>/dev/null || true; }
api() { # port, method, path [, body]; the body of the answer goes to $tmp/b, prints the status
  local port="$1" method="$2" path="$3"
  if [ -n "${4:-}" ]; then
    curl -s -o "$tmp/b" -w '%{http_code}' --max-time 30 -X "$method" -H "Authorization: Bearer $token" -H 'Content-Type: application/json' --data "$4" "http://127.0.0.1:$port$path" || true
  else
    curl -s -o "$tmp/b" -w '%{http_code}' --max-time 30 -X "$method" -H "Authorization: Bearer $token" "http://127.0.0.1:$port$path" || true
  fi
}
expect() { [ "$1" = "$2" ] || { [ -f "$tmp/b" ] && head -c 300 "$tmp/b" >&2; echo >&2; fail "$3 (got $1, wanted $2)"; }; pass "$3"; }
no_secrets() { # file, what
  local s
  for s in "${secrets[@]}"; do
    if grep -qF -e "$s" "$1"; then fail "a password, key or token is in $2"; fi
  done
  pass "no password, key or token in $2"
}

# ---------------------------------------------------------------- an 18 store, written through the service
# the volume is made by Compose (labels as an install has them); no container of it is kept
compose up --no-start postgres >/dev/null 2>&1 || fail "create the volume through compose"
compose rm -sf postgres >/dev/null 2>&1 || true
docker volume inspect "$vol" >/dev/null 2>&1 || fail "the volume $vol was not created"

POSTGRES_PASSWORD="$src_pw" docker run -d --rm --name "$src" -p 127.0.0.1::5432 -e POSTGRES_USER=paneloom -e POSTGRES_PASSWORD -e POSTGRES_DB=paneloom \
  "$new_image" >/dev/null || fail "start the fixture source server"
wait_init "$src"
srcport="$(docker port "$src" 5432/tcp | head -n1 | sed 's/.*://')"
psql_ "$src" -d postgres -c "CREATE DATABASE fixture_src" -c "CREATE ROLE fixture_reader LOGIN PASSWORD '$src_pw'" || fail "source database"
psql_ "$src" -d fixture_src <<SQL || fail "fill the source database"
CREATE SCHEMA crm;
CREATE TABLE crm.leads (id integer PRIMARY KEY, name text, stage text, amount numeric, created_at timestamptz, closed boolean);
INSERT INTO crm.leads SELECT g, 'sample ' || g, (ARRAY['new','qualified','won','lost'])[1 + g % 4], g * 10,
  timestamptz '2026-01-15' + (g * interval '9 days'), g % 5 = 0 FROM generate_series(1, 30) g;
GRANT USAGE ON SCHEMA crm TO fixture_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA crm TO fixture_reader;
SQL

start18 "$vol"
p1="$(free_port)"
serve "$p1"
pid1="$last_pid"
src_url="postgres://fixture_reader:$src_pw@127.0.0.1:$srcport/fixture_src"
expect "$(api "$p1" POST /api/v1/sources "$(jq -n --arg url "$src_url" '{key:"crm",name:"CRM",type:"postgres",url:$url,schema:"crm"}')")" 201 "18: source with a stored credential"
source_id="$(jq -r .id "$tmp/b")"
dash="$(jq -c . "$root/packages/catalog/fixtures/v2/crm-overview.json")"
expect "$(api "$p1" POST /api/v1/dashboards "$(jq -n --argjson d "$dash" --arg s "$source_id" '{sourceId:$s,dashboard:$d}')")" 201 "18: dashboard"
dash_id="$(jq -r .id "$tmp/b")"
expect "$(api "$p1" PUT "/api/v1/dashboards/$dash_id" "$(jq -n --argjson d "$dash" '{baseVersion:1,dashboard:($d + {title:"Upgrade test, second version"})}')")" 200 "18: second version"
widget="$(jq -r '.widgets[0].id' <<<"$dash")"
expect "$(api "$p1" POST "/api/v1/dashboards/$dash_id/widgets/$widget/run")" 200 "18: widget run (audit entry)"
printf 'name,amount\nalpha,1\nbeta,2\ngamma,3\n' >"$tmp/data.csv"
code="$(curl -s -o "$tmp/b" -w '%{http_code}' -X POST -H "Authorization: Bearer $token" -H 'Content-Type: text/csv' -H 'x-paneloom-filename: data.csv' \
  --data-binary "@$tmp/data.csv" "http://127.0.0.1:$p1/api/v1/sources/csv?key=upgrade&name=upgrade" || true)"
expect "$code" 201 "18: CSV dataset"
csv_id="$(jq -r .id "$tmp/b")"
api "$p1" GET "/api/v1/dashboards/$dash_id" >/dev/null && jq -S . "$tmp/b" >"$tmp/want-dashboard.json"
api "$p1" GET "/api/v1/dashboards/$dash_id/versions" >/dev/null && jq -S . "$tmp/b" >"$tmp/want-versions.json"
[ "$(jq '.versions | length' "$tmp/want-versions.json")" = "2" ] || fail "the 18 dashboard has no two versions"
expect "$(api "$p1" GET "/api/v1/sources/$csv_id/schema")" 200 "18: CSV schema"
jq -S . "$tmp/b" >"$tmp/want-csv-schema.json"
csv_rows "$seed" >"$tmp/want-csv.txt"
[ "$(wc -l <"$tmp/want-csv.txt" | tr -d ' ')" -ge 3 ] || fail "18: the CSV rows are not readable by the reader role"
stop "$pid1"
# the tables of both databases as the catalog lists them, to hold the row-count files against
ntables() { # container, database
  docker exec "$1" psql -U paneloom -d "$2" -Atc "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')"
}
want18_main="$(ntables "$seed" paneloom)"; want18_sbx="$(ntables "$seed" paneloom_sandbox)"
# the store has many tables; the sandbox holds one, the table of the CSV dataset loaded above
[ "$want18_main" -ge 2 ] && [ "$want18_sbx" -ge 1 ] || fail "18: too few tables (store $want18_main, want 2 or more; sandbox $want18_sbx, want 1 or more)"
stop18
listing "$vol" 18 >"$tmp/listing-18.txt"
[ -s "$tmp/listing-18.txt" ] || fail "no files below 18/"
pass "the 18 store is written and stopped"

# ---------------------------------------------------------------- the 19 stack refuses the 18 volume
if compose up -d --wait postgres >"$tmp/up.log" 2>&1; then fail "the 19 stack started on an 18 volume"; fi
pass "the 19 stack does not start on the 18 volume"
logs="$(compose logs --no-color postgres 2>&1 || true)"
[[ "$logs" == *"holds a PostgreSQL 18 store"* ]] || fail "the postgres log does not name PostgreSQL 18"
[[ "$logs" == *'deploy/README.md "Upgrading the store from PostgreSQL 18 to 19"'* ]] || fail "the postgres log does not name the README section"
pass "the refusal names PostgreSQL 18 and the README section"
# with the app: it must never start (no build: the dependency fails first)
if compose up -d --no-build --wait app >/dev/null 2>&1; then fail "the app started on an 18 volume"; fi
[ -z "$(compose ps -aq app)" ] || fail "an app container was created"
pass "the app never started"
compose down >/dev/null 2>&1 || true
[ "$(names "$vol" 19 2>/dev/null | wc -l | tr -d ' ')" = 0 ] || fail "a 19 directory exists after the refusal"
listing "$vol" 18 | diff -q - "$tmp/listing-18.txt" >/dev/null || fail "files below 18/ changed during the refusal"
pass "no 19 directory, files below 18/ unchanged"

# ---------------------------------------------------------------- refusals of the script
upgrade() { # args; output to $tmp/up.out, exit code in $rc
  rc=0
  bash "$here/upgrade-store.sh" "$@" >"$tmp/up.out" 2>&1 || rc=$?
}
refused() { # what, expected word in the output
  [ "$rc" -ne 0 ] || fail "$1: the script succeeded"
  grep -q 'deploy/README.md' "$tmp/up.out" || fail "$1: the message does not name deploy/README.md"
  [ -z "$2" ] || grep -qF -e "$2" "$tmp/up.out" || fail "$1: the message does not say '$2'"
  pass "refused: $1"
}
mkdir "$tmp/existing-out"
upgrade -p "$project" --out "$tmp/existing-out"
refused "an existing output directory" "exists already"

PANELOOM_DB_PASSWORD="x-dev-only" upgrade -p "$project" --out "$tmp/out-dev"
refused "a dev-only password" "dev-only"
[ ! -e "$tmp/out-dev" ] || fail "an output directory was made for a dev-only password"

docker volume create "$vol_empty" >/dev/null
upgrade -p "${project}-empty" --out "$tmp/out-empty"
refused "an empty volume" "no PostgreSQL 18 store"
[ ! -e "$tmp/out-empty" ] || fail "an output directory was made for an empty volume"

docker volume create "$vol_has19" >/dev/null
look "$vol_has19" 'true' >/dev/null
docker run --rm --user 70:70 --network none --read-only --cap-drop ALL -v "$vol_has19:/var/lib/postgresql" --entrypoint sh "$new_image" -c \
  'mkdir -p /var/lib/postgresql/18/docker /var/lib/postgresql/19 && echo 18 > /var/lib/postgresql/18/docker/PG_VERSION' || fail "prepare the has19 volume"
upgrade -p "${project}-has19" --out "$tmp/out-has19"
refused "a volume with a 19 directory" "19 directory"

# an extra role: refused after the backup, before any 19 directory
start18 "$vol"
psql_ "$seed" -d postgres -c "CREATE ROLE stray_role" || fail "create the stray role"
stop18
upgrade -p "$project" --out "$tmp/out-stray"
refused "a store with an extra role" "stray_role"
[ "$(names "$vol" 19 2>/dev/null | wc -l | tr -d ' ')" = 0 ] || fail "a 19 directory exists after the shape refusal"
look "$vol" 'test ! -e /var/lib/postgresql/19' || fail "a 19 directory exists after the shape refusal"
pass "no 19 directory after the shape refusal"
start18 "$vol"
psql_ "$seed" -d postgres -c "DROP ROLE stray_role" || fail "drop the stray role"
stop18
listing "$vol" 18 >"$tmp/listing-18.txt"

# ---------------------------------------------------------------- the upgrade
names "$vol" 18/docker/base | grep -v 'pg_internal.init$' >"$tmp/names-18-before.txt"
upgrade -p "$project" --out "$tmp/backup"
[ "$rc" -eq 0 ] || { cat "$tmp/up.out" >&2; fail "the upgrade script failed"; }
pass "the upgrade script ran"
no_secrets "$tmp/up.out" "the script output"
rows_listed() { # file, database: how many tables it counts (issue 811: the loop once stopped after the first table)
  grep -c "^$2 " "$1" || true
}
ls "$tmp/backup" >"$tmp/backup-names.txt"
no_secrets "$tmp/backup-names.txt" "the names in the backup directory"
[ -s "$tmp/backup/paneloom.dump" ] && [ -s "$tmp/backup/paneloom_sandbox.dump" ] && [ -s "$tmp/backup/globals.sql" ] || fail "the backup files are missing"
# pg_internal.init is a cache the server rewrites at every start; it is not data
names "$vol" 18/docker/base | grep -v 'pg_internal.init$' | diff - "$tmp/names-18-before.txt" >&2 || fail "the files of 18/docker/base changed"
look "$vol" 'test -f /var/lib/postgresql/18/docker/PG_VERSION && test -f /var/lib/postgresql/19/docker/PG_VERSION' || fail "18 or 19 directory missing"
pass "the 18 directory is still there beside 19"
# a second run is refused: the 19 directory exists now
upgrade -p "$project" --out "$tmp/backup-again"
refused "a second run" "19 directory"

check_data() { # port, what, container of the server
  local port="$1" what="$2"
  expect "$(api "$port" GET "/api/v1/dashboards/$dash_id")" 200 "$what: the dashboard reads back"
  jq -S . "$tmp/b" | diff -q - "$tmp/want-dashboard.json" >/dev/null || fail "$what: the dashboard differs"
  expect "$(api "$port" GET "/api/v1/dashboards/$dash_id/versions")" 200 "$what: the versions read back"
  jq -S . "$tmp/b" | diff -q - "$tmp/want-versions.json" >/dev/null || fail "$what: the versions differ"
  expect "$(api "$port" GET "/api/v1/sources/$source_id/schema")" 200 "$what: the credential decrypts and the source answers"
  expect "$(api "$port" GET "/api/v1/runs?limit=50")" 200 "$what: the audit entries list"
  [ "$(jq -r '[.runs[] | select(.kind == "run" and .status == "ok")] | length' "$tmp/b")" -ge 1 ] || fail "$what: the audit entry is missing"
  expect "$(api "$port" GET "/api/v1/sources/$csv_id/schema")" 200 "$what: the CSV dataset's table is listed"
  jq -S . "$tmp/b" | diff -q - "$tmp/want-csv-schema.json" >/dev/null || fail "$what: the CSV schema differs"
  csv_rows "$3" | diff -q - "$tmp/want-csv.txt" >/dev/null || fail "$what: the CSV rows differ"
  pass "$what: the CSV rows are equal (read with the reader role)"
}

compose up -d --wait postgres >"$tmp/up19.log" 2>&1 || { cat "$tmp/up19.log" >&2; fail "the 19 stack did not start after the upgrade"; }
pass "the 19 stack starts on the upgraded volume"
cid="$(compose ps -q postgres)"
for v in 18 19; do
  if [ "$v" = 18 ]; then wm="$want18_main"; ws="$want18_sbx"; else wm="$(ntables "$cid" paneloom)"; ws="$(ntables "$cid" paneloom_sandbox)"; fi
  [ "$(rows_listed "$tmp/backup/row-counts-$v.txt" paneloom)" = "$wm" ] || fail "row-counts-$v.txt does not list every table of paneloom ($wm)"
  [ "$(rows_listed "$tmp/backup/row-counts-$v.txt" paneloom_sandbox)" = "$ws" ] || fail "row-counts-$v.txt does not list every table of paneloom_sandbox ($ws)"
done
pass "the row-count files list every table of both databases, before and after"
ver="$(docker exec "$cid" psql -U paneloom -d paneloom -Atc 'SHOW server_version_num')"
[ "$ver" -ge 190000 ] || fail "server_version_num is $ver"
pass "server_version_num $ver"
# a restart of the 19 store prints no refusal
compose stop postgres >/dev/null 2>&1
compose up -d --wait postgres >"$tmp/up19.log" 2>&1 || fail "the 19 stack did not restart"
! compose logs --no-color postgres 2>&1 | grep -q 'paneloom: the pgdata volume' || fail "the check printed a refusal on a 19 store"
pass "restart of the 19 store"

p2="$(free_port)"
serve "$p2"
pid2="$last_pid"
check_data "$p2" "19" "$cid"
# a new CSV upload works, with the sandbox roles of the variables
code="$(curl -s -o "$tmp/b" -w '%{http_code}' -X POST -H "Authorization: Bearer $token" -H 'Content-Type: text/csv' -H 'x-paneloom-filename: more.csv' \
  --data-binary "@$tmp/data.csv" "http://127.0.0.1:$p2/api/v1/sources/csv?key=upgrade2&name=upgrade2" || true)"
expect "$code" 201 "19: a new CSV upload"
new_id="$(jq -r .id "$tmp/b")"
expect "$(api "$p2" DELETE "/api/v1/sources/$new_id")" 204 "19: the new dataset is removed again"
no_secrets "$tmp/serve-$p2.log" "the service log"
stop "$pid2"

# ---------------------------------------------------------------- rollback: the 18 image on the same volume
compose down >/dev/null 2>&1 || true
start18 "$vol"
p3="$(free_port)"
serve "$p3"
pid3="$last_pid"
check_data "$p3" "rollback to 18" "$seed"
stop "$pid3"
stop18

# ---------------------------------------------------------------- cleanup of the 18 directory, as documented
# (root without capabilities except DAC_OVERRIDE: the directory 18 itself is owned by root, the cluster below it by uid 70)
docker run --rm --user 0 --cap-drop ALL --cap-add DAC_OVERRIDE --security-opt no-new-privileges --network none --read-only \
  -v "$vol:/var/lib/postgresql" "$new_image" rm -rf /var/lib/postgresql/18 || fail "the cleanup command"
look "$vol" 'test ! -e /var/lib/postgresql/18 && test -f /var/lib/postgresql/19/docker/PG_VERSION' || fail "cleanup removed more or less than 18"
compose up -d --wait postgres >"$tmp/up19.log" 2>&1 || fail "the 19 stack did not start after the cleanup"
p4="$(free_port)"
serve "$p4"
pid4="$last_pid"
check_data "$p4" "after cleanup" "$(compose ps -q postgres)"
stop "$pid4"

echo "upgrade store test passed"
