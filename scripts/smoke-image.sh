#!/usr/bin/env bash
# Read-only smoke test of the production image. Usage: scripts/smoke-image.sh IMAGE
set -euo pipefail

image="${1:?usage: smoke-image.sh IMAGE}"
id="paneloom-smoke-$$-$RANDOM"
net="$id-net"
internal="$id-int"
pg="$id-pg"
app="$id-app"
postgres_image="postgres:19-alpine@sha256:cac45fb483caee3668946088a1c0532db89d5285c28dbfeac889b4068296e06f"
db_url="postgres://paneloom:smoke-test-password@$pg:5432/paneloom"
hardening=(--read-only --cap-drop=ALL --security-opt no-new-privileges --user 65532)

# Remove only what this run created.
cleanup() {
  # every container of this run has the unique prefix $id
  docker ps -aq --filter "name=$id" | xargs docker rm -f -v >/dev/null 2>&1 || true
  docker network rm "$net" "$internal" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
  echo "smoke test FAILED: $1" >&2
  exit 1
}

docker network create "$net" >/dev/null || fail "create network"
docker run -d --rm --name "$pg" --network "$net" \
  -e POSTGRES_USER=paneloom -e POSTGRES_PASSWORD=smoke-test-password -e POSTGRES_DB=paneloom \
  "$postgres_image" >/dev/null || fail "start postgres"
ready=""
for _ in $(seq 1 60); do
  if docker exec "$pg" pg_isready -U paneloom -d paneloom >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ -n "$ready" ] || fail "postgres did not become ready"
sleep 2

docker run --rm --name "$app-migrate" --network "$net" "${hardening[@]}" \
  -e DATABASE_URL="$db_url" "$image" migrate >/dev/null || fail "migrate"

# keep: the exit code is read with docker inspect after docker stop; the cleanup removes it with -v
docker run -d --name "$app" --network "$net" "${hardening[@]}" \
  -e DATABASE_URL="$db_url" -e AUTH_TOKEN=smoke-test-token-0123456789 \
  -e SECRET_KEY=3f8a1c5e9b2d47608a1e3c5f7b9d2046e8a1c3f5b7d9024681a3c5e7f9b1d357 \
  -p 127.0.0.1::8080 "$image" serve >/dev/null || fail "start serve"
port="$(docker port "$app" 8080/tcp | head -n1 | sed 's/.*://')"
[ -n "$port" ] || fail "published port"

code() { curl -s -o /dev/null -w '%{http_code}' --max-time 3 "http://127.0.0.1:$port/$1" || true; }
ok=""
for _ in $(seq 1 30); do
  if [ "$(code readyz)" = "200" ]; then ok=1; break; fi
  sleep 1
done
[ -n "$ok" ] || fail "readyz did not return 200"
for p in livez startupz readyz; do
  [ "$(code "$p")" = "200" ] || fail "/$p did not return 200"
done

# the app is served from /app/public with its security headers
headers="$(curl -s -D - -o /dev/null --max-time 3 "http://127.0.0.1:$port/" || true)"
echo "$headers" | head -n1 | grep -q " 200" || fail "GET / did not return 200"
echo "$headers" | grep -qi '^content-security-policy:' || fail "GET / has no content-security-policy"

docker exec "$app" /nodejs/bin/node /app/dist/cli.js healthcheck || fail "healthcheck inside the container"

# node is PID 1 and the only process
top="$(docker top "$app" -o pid,args | tail -n +2 | sed '/^[[:space:]]*$/d')"
[ "$(echo "$top" | wc -l | tr -d ' ')" = "1" ] || fail "more than one process in the container: $top"
echo "$top" | grep -q '/nodejs/bin/node /app/dist/cli.js serve$' || fail "the only process is not node serve: $top"

# the image HEALTHCHECK turns healthy within 60 s
healthy=""
for _ in $(seq 1 30); do
  if [ "$(docker inspect --format '{{.State.Health.Status}}' "$app")" = "healthy" ]; then healthy=1; break; fi
  sleep 2
done
[ -n "$healthy" ] || fail "the image healthcheck did not turn healthy within 60 s"

docker stop --time 20 "$app" >/dev/null || fail "docker stop"
exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$app")"
[ "$exit_code" = "0" ] || fail "exit code after docker stop was $exit_code, expected 0"

# the same run with a tmpfs /tmp, under an arbitrary UID and with --init: ready inside the container, stops with exit 0
variant() { # name, then docker run flags that replace or add to the hardening
  local name="$app-$1" user=65532
  shift
  if [ "${1:-}" = "--user" ]; then user="$2"; shift 2; fi
  # keep: the exit code is read with docker inspect after docker stop; the cleanup removes it with -v
  docker run -d --name "$name" --network "$net" --read-only --cap-drop=ALL --security-opt no-new-privileges --user "$user" "$@" \
    -e DATABASE_URL="$db_url" -e AUTH_TOKEN=smoke-test-token-0123456789 \
    -e SECRET_KEY=3f8a1c5e9b2d47608a1e3c5f7b9d2046e8a1c3f5b7d9024681a3c5e7f9b1d357 \
    "$image" serve >/dev/null || fail "start variant $name"
  local up=""
  for _ in $(seq 1 30); do
    if docker exec "$name" /nodejs/bin/node /app/dist/cli.js healthcheck readyz >/dev/null 2>&1; then up=1; break; fi
    sleep 1
  done
  [ -n "$up" ] || { docker logs "$name" >&2 || true; fail "variant $name did not become ready"; }
  docker stop --time 20 "$name" >/dev/null || fail "docker stop of variant $name"
  [ "$(docker inspect --format '{{.State.ExitCode}}' "$name")" = "0" ] || fail "variant $name did not exit 0"
}
variant tmpfs --tmpfs /tmp
variant uid --user 10001:10001
variant init --init

# no outbound connection other than the database: the same run on a network without any route out
docker network create --internal "$internal" >/dev/null || fail "create internal network"
docker network connect "$internal" "$pg" || fail "connect postgres to the internal network"
# keep: docker logs is read after the run; the cleanup removes it with -v
docker run -d --name "$app-internal" --network "$internal" "${hardening[@]}" \
  -e DATABASE_URL="$db_url" -e AUTH_TOKEN=smoke-test-token-0123456789 \
  -e SECRET_KEY=3f8a1c5e9b2d47608a1e3c5f7b9d2046e8a1c3f5b7d9024681a3c5e7f9b1d357 \
  "$image" serve >/dev/null || fail "start serve on the internal network"
up=""
for _ in $(seq 1 30); do
  if docker exec "$app-internal" /nodejs/bin/node /app/dist/cli.js healthcheck readyz >/dev/null 2>&1; then up=1; break; fi
  sleep 1
done
[ -n "$up" ] || fail "readyz did not return 200 on the internal network"
if docker logs "$app-internal" 2>&1 | grep -qE 'ENOTFOUND|EAI_AGAIN|getaddrinfo|ECONNREFUSED|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH'; then
  fail "the service tried to reach something other than the database"
fi

# the shipped migrations are the ones of the repository (same checksums)
expected="$(cd "$(dirname "$0")/../packages/backend/migrations" && for f in *.sql; do
  printf '%s|%s|%s\n' "$((10#${f%%_*}))" "$(echo "${f#*_}" | sed 's/\.sql$//')" "$(shasum -a 256 "$f" | cut -d' ' -f1)"
done)"
actual="$(docker exec "$pg" psql -U paneloom -d paneloom -tAc 'SELECT version, name, checksum FROM schema_migrations ORDER BY version')"
[ "$expected" = "$actual" ] || fail "applied migrations differ from the repository files"

echo "smoke test passed"
