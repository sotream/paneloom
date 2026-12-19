#!/usr/bin/env bash
# Upgrades the store of a Compose install from PostgreSQL 18 to the major of deploy/compose.yaml, by dump and restore
# with the two official images (deploy/README.md, "Upgrading the store from PostgreSQL 18 to 19").
#
#   scripts/upgrade-store.sh [-p PROJECT] [--out DIR]
#
# Stops the app and postgres containers of the Compose project (stop, never down), dumps the store with the 18 server
# into DIR on the host (default ./paneloom-store-backup-<UTC timestamp>), creates the 19 cluster beside the 18 one in the
# same volume as a new install does, restores both databases into it and compares row counts. It never changes or removes
# the 18 directory (only the 18 server writes to it) and prints no password. Needs: docker (Engine 26+), jq.
# Option --allow-dev-passwords accepts the dev-only default passwords of deploy/compose.yaml (refused otherwise).
set -euo pipefail
umask 077

here="$(cd "$(dirname "$0")" && pwd)"
compose_file="$here/../deploy/compose.yaml"
project="paneloom"
out=""
# ponytail: the old image is a constant of this script, the 18 image that deploy/compose.yaml ran before this change;
# the next major changes it (and the new one comes from compose.yaml)
old_image="postgres:18-alpine@sha256:123b17998ccaf47e53b502e8c6a1e79afd8f579c6f3eec83c563da026f957395"
new_major=19
allow_dev=false

while [ $# -gt 0 ]; do
  case "$1" in
    -p) project="${2:?-p needs a project name}"; shift 2 ;;
    --out) out="${2:?--out needs a directory}"; shift 2 ;;
    --allow-dev-passwords) allow_dev=true; shift ;;
    -h | --help) sed -n 2,10p "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done
[ -n "$out" ] || out="./paneloom-store-backup-$(date -u +%Y%m%dT%H%M%SZ)"
volume="${project}_pgdata"
c_old="${project}-upgrade-old"
c_new="${project}-upgrade-new"
readme='deploy/README.md "Upgrading the store from PostgreSQL 18 to 19"'
created19=false
started=""
done_ok=false
stopped=false

say() { echo "upgrade-store: $1"; }
fail() {
  echo "upgrade-store FAILED: $1" >&2
  echo "See $readme." >&2
  if [ "$stopped" = true ]; then
    echo "The app and postgres containers of project $project are stopped. To run the old 18 stack meanwhile, see step 5 (rollback) in the README section." >&2
  fi
  exit 1
}

# the same hardening for every container: uid 70 (the image's postgres user, owner of the volume), read-only root
base=(--user 70:70 --read-only --tmpfs /var/run/postgresql --tmpfs /tmp --cap-drop ALL
  --security-opt no-new-privileges --network none)
hardened=("${base[@]}" -v "$volume:/var/lib/postgresql")

cleanup() {
  local rc=$?
  for c in $started; do docker rm -f -v "$c" >/dev/null 2>&1 || true; done
  if [ "$done_ok" != true ] && [ "$rc" -ne 0 ]; then
    if [ "$created19" = true ] && [ -n "${new_image:-}" ]; then
      # only the directory this run created; the 18 directory is never removed
      if docker run --rm "${hardened[@]}" --entrypoint rm "$new_image" -rf /var/lib/postgresql/19 >/dev/null 2>&1; then
        echo "upgrade-store: removed the 19 directory this run created. The 18 directory is untouched." >&2
      else
        echo "upgrade-store: could not remove the 19 directory this run created. Move it aside before a new run: docker run --rm --user 70:70 --network none -v $volume:/var/lib/postgresql --entrypoint mv <the postgres image> /var/lib/postgresql/19 /var/lib/postgresql/19.failed" >&2
      fi
    fi
    [ -d "$out" ] && echo "upgrade-store: the backup is in $out (kept)." >&2
  fi
}
trap cleanup EXIT

command -v docker >/dev/null 2>&1 || fail "docker is not available"
command -v jq >/dev/null 2>&1 || fail "jq is not available"
docker info >/dev/null 2>&1 || fail "the Docker daemon does not answer"
# the 19 container gets one subdirectory of the volume (volume-subpath), which needs Docker Engine 26 or newer
dv="$(docker version --format '{{.Server.Version}}' 2>/dev/null || true)"
case "${dv%%.*}" in '' | *[!0-9]*) fail "cannot read the Docker Engine version (needs 26 or newer)" ;; esac
[ "${dv%%.*}" -ge 26 ] || fail "Docker Engine $dv is too old: the upgrade needs 26 or newer (volume subpath). Nothing was changed"
[ -e "$out" ] && fail "the output directory $out exists already"
docker volume inspect "$volume" >/dev/null 2>&1 || fail "the volume $volume does not exist (project $project; use -p)"
for c in "$c_old" "$c_new"; do
  [ -z "$(docker ps -aq --filter "name=^${c}\$")" ] || fail "a container named $c exists already"
done

# Compose resolves the image and the passwords exactly as `up` does: the environment, then deploy/.env, then the defaults.
# The token and key only have to exist for the parse. The three passwords have no placeholder on purpose: they are the store's own, from the environment or deploy/.env, and a made-up value would be used below.
cfg="$(PANELOOM_AUTH_TOKEN="${PANELOOM_AUTH_TOKEN:-unused}" PANELOOM_SECRET_KEY="${PANELOOM_SECRET_KEY:-unused}" \
  docker compose -p "$project" -f "$compose_file" config --format json)" || fail "docker compose config failed. PANELOOM_DB_PASSWORD, PANELOOM_SANDBOX_WRITER_PASSWORD and PANELOOM_SANDBOX_READER_PASSWORD must be set to the values the store has (environment or deploy/.env)"
new_image="$(jq -r '.services.postgres.image' <<<"$cfg")"
[ -n "$new_image" ] && [ "$new_image" != null ] || fail "no postgres image in deploy/compose.yaml"
case "$new_image" in *@sha256:*) ;; *) fail "the postgres image in deploy/compose.yaml is not pinned by digest" ;; esac
case "$new_image" in postgres:"$new_major"-* | postgres:"$new_major"@* | postgres:"$new_major".*) ;; *) fail "the postgres image in deploy/compose.yaml is not PostgreSQL $new_major ($new_image): this script upgrades 18 to $new_major" ;; esac
pg_user="$(jq -r '.services.postgres.environment.POSTGRES_USER' <<<"$cfg")"
pg_db="$(jq -r '.services.postgres.environment.POSTGRES_DB' <<<"$cfg")"
export POSTGRES_USER="$pg_user" POSTGRES_DB="$pg_db"
POSTGRES_PASSWORD="$(jq -r '.services.postgres.environment.POSTGRES_PASSWORD' <<<"$cfg")"
SANDBOX_WRITER_PASSWORD="$(jq -r '.services.postgres.environment.SANDBOX_WRITER_PASSWORD' <<<"$cfg")"
SANDBOX_READER_PASSWORD="$(jq -r '.services.postgres.environment.SANDBOX_READER_PASSWORD' <<<"$cfg")"
export POSTGRES_PASSWORD SANDBOX_WRITER_PASSWORD SANDBOX_READER_PASSWORD
unset cfg
if [ "$allow_dev" != true ]; then
  for pw in "$POSTGRES_PASSWORD" "$SANDBOX_WRITER_PASSWORD" "$SANDBOX_READER_PASSWORD"; do
    case "$pw" in *-dev-only) fail "a database password is still a dev-only default of deploy/compose.yaml. Set PANELOOM_DB_PASSWORD, PANELOOM_SANDBOX_WRITER_PASSWORD and PANELOOM_SANDBOX_READER_PASSWORD to the values the store has, or pass --allow-dev-passwords if it really uses the defaults. Nothing was changed" ;; esac
  done
fi

# what the volume holds
layout="$(docker run --rm "${hardened[@]}" --entrypoint sh "$new_image" -c \
  'for d in 18 19; do if [ -e /var/lib/postgresql/$d ]; then echo "dir$d"; fi; done; if [ -f /var/lib/postgresql/18/docker/PG_VERSION ]; then echo has18; fi' 2>/dev/null)" ||
  fail "cannot read the volume $volume"
case "$layout" in *dir19*) fail "the volume already has a 19 directory (an earlier attempt, or an empty start). Nothing was changed" ;; esac
case "$layout" in *has18*) ;; *) fail "the volume $volume holds no PostgreSQL 18 store" ;; esac

# the old image: local, or pulled once (pinned by digest); refused before the stack is touched
docker image inspect "$old_image" >/dev/null 2>&1 || docker pull "$old_image" >/dev/null 2>&1 ||
  fail "the 18 image $old_image is not local and cannot be pulled. Nothing was changed"

say "stopping app and postgres of project $project (stop, not down)"
PANELOOM_AUTH_TOKEN="${PANELOOM_AUTH_TOKEN:-unused}" PANELOOM_SECRET_KEY="${PANELOOM_SECRET_KEY:-unused}" \
  PANELOOM_DB_PASSWORD="${PANELOOM_DB_PASSWORD:-unused}" PANELOOM_SANDBOX_WRITER_PASSWORD="${PANELOOM_SANDBOX_WRITER_PASSWORD:-unused}" PANELOOM_SANDBOX_READER_PASSWORD="${PANELOOM_SANDBOX_READER_PASSWORD:-unused}" \
  docker compose -p "$project" -f "$compose_file" stop app postgres >/dev/null 2>&1 || fail "docker compose stop failed"
stopped=true

mkdir -p "$out"
cr="$(cd "$out" && pwd)"

wait_ready() {
  local n=0
  until docker exec "$1" pg_isready -q -h /var/run/postgresql -U "$pg_user" >/dev/null 2>&1; do
    n=$((n + 1))
    [ "$n" -le 120 ] || fail "the server in $1 did not become ready"
    [ "$(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" = true ] || fail "the server container $1 stopped"
    sleep 1
  done
}
psql_in() { docker exec -i "$1" psql -U "$pg_user" -v ON_ERROR_STOP=1 -Atq "${@:2}"; }

# "<database> <schema.table> <rows>" for every table of a database
counts() {
  local c="$1" db t n
  for db in "$pg_db" paneloom_sandbox; do
    # the tables come in on fd 3: psql_in runs `docker exec -i`, which would swallow the loop's stdin (issue 811)
    while IFS= read -r t <&3; do
      [ -n "$t" ] || continue
      n="$(psql_in "$c" -d "$db" -c "SELECT count(*) FROM $t")"
      echo "$db $t $n"
    done 3< <(psql_in "$c" -d "$db" -c "SELECT quote_ident(schemaname)||'.'||quote_ident(tablename) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') ORDER BY 1")
  done
}

say "1/5 backup: starting the 18 server on $volume"
started="$started $c_old"
docker run -d --rm --name "$c_old" "${hardened[@]}" "$old_image" postgres >/dev/null || fail "cannot start the 18 server"
wait_ready "$c_old"

docker exec "$c_old" pg_dumpall -U "$pg_user" --globals-only >"$cr/globals.sql" || fail "pg_dumpall failed"
docker exec "$c_old" pg_dump -U "$pg_user" --format=custom -d "$pg_db" >"$cr/$pg_db.dump" || fail "pg_dump of $pg_db failed"
docker exec "$c_old" pg_dump -U "$pg_user" --format=custom -d paneloom_sandbox >"$cr/paneloom_sandbox.dump" ||
  fail "pg_dump of paneloom_sandbox failed (is this a Compose quick start store?)"
for f in globals.sql "$pg_db.dump" paneloom_sandbox.dump; do
  [ -s "$cr/$f" ] || fail "the backup file $f is empty"
done
for f in "$pg_db.dump" paneloom_sandbox.dump; do
  docker exec -i "$c_old" pg_restore --list <"$cr/$f" >/dev/null || fail "pg_restore cannot read $f"
done
counts "$c_old" >"$cr/row-counts-18.txt" || fail "counting the rows failed"
say "backup written to $cr"

say "2/5 shape of the store"
# the names go in as psql variables, not into the SQL text
extra_roles="$(psql_in "$c_old" -d postgres -v u="$pg_user" <<'SQL'
SELECT rolname FROM pg_roles WHERE rolname NOT LIKE 'pg\_%' AND rolname NOT IN (:'u','paneloom','paneloom_sandbox_writer','paneloom_sandbox_reader') ORDER BY 1
SQL
)"
extra_dbs="$(psql_in "$c_old" -d postgres -v d="$pg_db" <<'SQL'
SELECT datname FROM pg_database WHERE NOT datistemplate AND datname NOT IN (:'d','paneloom_sandbox','postgres') ORDER BY 1
SQL
)"
docker stop -t 120 "$c_old" >/dev/null
if [ -n "$extra_roles$extra_dbs" ]; then
  {
    echo "upgrade-store: this store was changed by hand. Roles and databases the script does not know:"
    while IFS= read -r x; do [ -z "$x" ] || echo "  role $x"; done <<<"$extra_roles"
    while IFS= read -r x; do [ -z "$x" ] || echo "  database $x"; done <<<"$extra_dbs"
    echo "Nothing was created. The backup in $cr is kept. The app and postgres containers of project $project are stopped; to run the old 18 stack meanwhile see step 5 (rollback). Use the manual path in $readme."
  } >&2
  exit 1
fi

say "3/5 new cluster: starting the 19 image on $volume"
created19=true
# The official entrypoint refuses to initialise when it sees another major's data below /var/lib/postgresql. So the 19
# container gets only the subdirectory 19 of the volume (volume-subpath), and creates 19/docker there as on a new install.
docker run --rm "${hardened[@]}" --entrypoint mkdir "$new_image" /var/lib/postgresql/19 >/dev/null || fail "cannot create the 19 directory"
started="$started $c_new"
# keep: no --rm, the log of a failed start is read before the cleanup removes it with -v
docker run -d --name "$c_new" "${base[@]}" --mount "type=volume,src=$volume,dst=/var/lib/postgresql/19,volume-subpath=19" \
  -e POSTGRES_USER -e POSTGRES_DB -e POSTGRES_PASSWORD -e SANDBOX_WRITER_PASSWORD -e SANDBOX_READER_PASSWORD \
  -v "$here/../deploy/postgres-init:/docker-entrypoint-initdb.d:ro" "$new_image" postgres >/dev/null || fail "cannot start the 19 server"
n=0
until [[ "$(docker logs "$c_new" 2>&1)" == *"PostgreSQL init process complete"* ]]; do
  n=$((n + 1))
  [ "$n" -le 180 ] || fail "the 19 cluster was not created in time"
  if [ "$(docker inspect -f '{{.State.Running}}' "$c_new" 2>/dev/null)" != true ]; then
    # init SQL may log a role password: show nothing that mentions one
    docker logs --tail 30 "$c_new" 2>&1 | grep -vi password | tail -n 10 >&2 || true
    fail "the 19 container stopped while creating the cluster"
  fi
  sleep 1
done
wait_ready "$c_new"
ver="$(psql_in "$c_new" -d postgres -c "SHOW server_version_num")"
[ "${ver:-0}" -ge "${new_major}0000" ] && [ "${ver:-0}" -lt "$((new_major + 1))0000" ] || fail "the new server reports version $ver, not PostgreSQL $new_major"

say "4/5 restore"
docker exec -i "$c_new" pg_restore -U "$pg_user" --exit-on-error -d "$pg_db" <"$cr/$pg_db.dump" >/dev/null || fail "restore of $pg_db failed"
docker exec -i "$c_new" pg_restore -U "$pg_user" --exit-on-error -d paneloom_sandbox <"$cr/paneloom_sandbox.dump" >/dev/null ||
  fail "restore of paneloom_sandbox failed"
counts "$c_new" >"$cr/row-counts-19.txt" || fail "counting the rows failed"
cmp -s "$cr/row-counts-18.txt" "$cr/row-counts-19.txt" || fail "the row counts differ (compare $cr/row-counts-18.txt and $cr/row-counts-19.txt)"
say "row counts equal ($(wc -l <"$cr/row-counts-19.txt" | tr -d ' ') tables)"

docker stop -t 120 "$c_new" >/dev/null && docker rm -v "$c_new" >/dev/null
done_ok=true

cat <<EOF
upgrade-store: 5/5 done. The 18 directory in $volume is untouched.
  Backup:    $cr
  Next:      docker compose -f deploy/compose.yaml up -d --wait
  Rollback:  before cleanup, docker compose down (no -v) and up with the previous deploy/compose.yaml; after cleanup, restore the dump.
  Cleanup:   only after you checked the 19 stack, see $readme. No script removes the 18 directory.
EOF
