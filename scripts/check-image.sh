#!/usr/bin/env bash
# Static checks of the production image: configuration, labels, contents and size.
# Usage: scripts/check-image.sh IMAGE. A release image sets all of EXPECT_VERSION, EXPECT_REVISION and EXPECT_CREATED (the
# label values it was built with); with none set the labels must be the defaults of a build without arguments.
# It starts no container; it only creates one stopped container to read the files
# and removes it again.
set -euo pipefail

image="${1:?usage: check-image.sh IMAGE}"
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
cid=""
cleanup() {
  [ -z "$cid" ] || docker rm -f -v "$cid" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT

fail() {
  echo "image check FAILED: $1" >&2
  exit 1
}
pass() { echo "ok  $1"; }
cfg() { docker image inspect "$image" --format "{{json $1}}"; }

# configuration
[ "$(cfg .Config.User | jq -r .)" = "65532:65532" ] || fail "user is not 65532:65532"
[ "$(cfg .Config.WorkingDir | jq -r .)" = "/app" ] || fail "WORKDIR is not /app"
[ "$(cfg .Config.ExposedPorts | jq -r 'keys | join(",")')" = "8080/tcp" ] || fail "EXPOSE is not 8080"
[ "$(cfg .Config.Entrypoint | jq -c .)" = '["/nodejs/bin/node","/app/dist/cli.js"]' ] || fail "entrypoint"
[ "$(cfg .Config.Cmd | jq -c .)" = '["serve"]' ] || fail "default command is not serve"
[ "$(cfg .Config.StopSignal | jq -r .)" = "SIGTERM" ] || fail "stop signal is not SIGTERM"
[ "$(cfg .Config.Healthcheck.Test | jq -c .)" = '["CMD","/nodejs/bin/node","/app/dist/cli.js","healthcheck"]' ] || fail "healthcheck"
pass "user, workdir, port, entrypoint, command, stop signal, healthcheck"

# labels: the defaults of a build without arguments, or the release values (all three or none)
set_n=0
for v in EXPECT_VERSION EXPECT_REVISION EXPECT_CREATED; do [ -z "${!v:-}" ] || set_n=$((set_n + 1)); done
[ "$set_n" = 0 ] || [ "$set_n" = 3 ] || fail "set all of EXPECT_VERSION, EXPECT_REVISION and EXPECT_CREATED, or none"
want_version="${EXPECT_VERSION:-0.0.0-dev}"
want_revision="${EXPECT_REVISION:-unknown}"
want_created="${EXPECT_CREATED:-1970-01-01T00:00:00Z}"
label() { cfg .Config.Labels | jq -r --arg k "org.opencontainers.image.$1" '.[$k] // ""'; }
[ "$(label version)" = "$want_version" ] || fail "label version is not $want_version"
[ "$(label revision)" = "$want_revision" ] || fail "label revision is not $want_revision"
[ "$(label created)" = "$want_created" ] || fail "label created is not $want_created"
[ "$(label title)" = "Paneloom" ] || fail "label title"
[ "$(label source)" = "https://github.com/sotream/paneloom" ] || fail "label source"
[ "$(label licenses)" = "NOASSERTION" ] || fail "label licenses"
[ -n "$(label description)" ] || fail "label description is empty"
label base.name | grep -q distroless || fail "label base.name does not name the distroless base"
pass "labels"

# size
size="$(docker image inspect "$image" --format '{{.Size}}')"
{ [ "$size" -gt 0 ] && [ "$size" -le 350000000 ]; } || fail "image size $size bytes is over 350000000"
pass "size $size bytes"

# no shell: nothing can be started as /bin/sh
if docker run --rm --entrypoint /bin/sh "$image" -c true >/dev/null 2>&1; then fail "a shell can be started in the image"; fi
pass "no shell can be started"

# contents
cid="$(docker create "$image")"
docker export "$cid" | tar -tf - > "$tmp/names"
docker export "$cid" | tar -tvf - | awk '{print $1}' > "$tmp/modes"
has() { grep -qxF "$1" "$tmp/names"; }
for p in bin/sh bin/bash usr/bin/sh usr/bin/bash bin/busybox usr/bin/apt usr/bin/apt-get usr/bin/dpkg usr/bin/curl usr/bin/wget \
  sbin/apk usr/local/bin/npm usr/local/bin/pnpm usr/local/bin/yarn nodejs/bin/npm nodejs/bin/npx nodejs/bin/corepack; do
  if has "$p" || has "$p/"; then fail "/$p exists in the image"; fi
done
pass "no shell, package manager, curl or wget"
has app/dist/cli.js || fail "/app/dist/cli.js is missing"
has app/migrations/0001_baseline.sql || fail "/app/migrations/0001_baseline.sql is missing"
grep -q '^app/node_modules/' "$tmp/names" || fail "no /app/node_modules"
pass "cli and baseline migration are present"

dev="$(grep '^app/node_modules/' "$tmp/names" | awk -F/ '{ s = ($3 == ".pnpm") ? $4 : $3; print s }' | grep -E '^(typescript|vitest|eslint|prettier|vite|@types)([@+].*)?$' | sort -u || true)"
[ -z "$dev" ] || fail "development dependencies in /app/node_modules: $dev"
pass "no development dependency in /app/node_modules"

# the test-only helpers of @paneloom/data (a statement runner that can commit, the conformance kit) must not ship
testonly="$(grep -E '/@paneloom/data/dist/(testing|conformance)(/|$)' "$tmp/names" | head -n 3 || true)"
[ -z "$testonly" ] || fail "test-only code of @paneloom/data in the image: $testonly"
data_dir="$(grep -E '/@paneloom/data/dist/index\.js$' "$tmp/names" | head -n 1 | sed 's#/index\.js$##' || true)"
[ -n "$data_dir" ] || fail "@paneloom/data is missing from the image"
mkdir "$tmp/data"
docker cp "$cid:/$data_dir/." "$tmp/data" >/dev/null
if grep -rqE 'unsafeExecute|injectionCorpus' "$tmp/data"; then fail "test-only code of @paneloom/data in $data_dir"; fi
pass "no test-only code of @paneloom/data"

# everything under /app is readable by every user, directories also searchable
unreadable="$(paste -d' ' "$tmp/modes" "$tmp/names" | awk '
  $2 == "app" || $2 ~ /^app\// {
    m = $1
    if (m ~ /^l/) next
    if (substr(m, 8, 1) != "r") print $2, m
    else if (m ~ /^d/ && substr(m, 10, 1) != "x" && substr(m, 10, 1) != "t") print $2, m
  }' | head -n 5)"
[ -z "$unreadable" ] || fail "not readable by every user: $unreadable"
pass "/app is readable by every user"

# nothing of the build context that must not ship
leak="$(grep -E '(^|/)\.env($|\.)|(^|/)\.git($|/)' "$tmp/names" | grep -v '\.env\.example$' | head -n 3 || true)"
[ -z "$leak" ] || fail "files that must not ship: $leak"
pass "no .env or .git"

# the shipped migrations are the ones of the repository
mkdir "$tmp/migrations"
docker cp "$cid:/app/migrations/." "$tmp/migrations" >/dev/null
diff -r "$root/packages/backend/migrations" "$tmp/migrations" >/dev/null || fail "the migrations in the image differ from packages/backend/migrations"
pass "migrations equal the repository files"

echo "image checks passed"
