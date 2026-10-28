#!/usr/bin/env bash
# Read-only smoke test of the production image. Usage: scripts/smoke-image.sh IMAGE
set -euo pipefail

image="${1:?usage: smoke-image.sh IMAGE}"
id="paneloom-smoke-$$-$RANDOM"
net="$id-net"
pg="$id-pg"
app="$id-app"
postgres_image="postgres:17-alpine@sha256:266d3c257594e195b309ae9d1805e54c788f1d7b375f56bf6c367aac6c917e7b"
db_url="postgres://paneloom:smoke-test-password@$pg:5432/paneloom"
hardening=(--read-only --cap-drop=ALL --security-opt no-new-privileges --user 65532)

# Remove only what this run created.
cleanup() {
  docker rm -f "$app" "$pg" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
  echo "smoke test FAILED: $1" >&2
  exit 1
}

docker network create "$net" >/dev/null || fail "create network"
docker run -d --name "$pg" --network "$net" \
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

docker run -d --name "$app" --network "$net" "${hardening[@]}" \
  -e DATABASE_URL="$db_url" -e AUTH_TOKEN=smoke-test-token-0123456789 \
  -e SECRET_KEY=0000000000000000000000000000000000000000000000000000000000000000 \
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

docker stop --time 20 "$app" >/dev/null || fail "docker stop"
exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$app")"
[ "$exit_code" = "0" ] || fail "exit code after docker stop was $exit_code, expected 0"

echo "smoke test passed"
