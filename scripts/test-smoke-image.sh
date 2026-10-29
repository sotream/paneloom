#!/usr/bin/env bash
# Tests scripts/smoke-image.sh itself: it must fail on an image that writes to /app at start and name the failed check,
# fail for an image that does not exist, and leave no container or network behind in either case.
# Usage: scripts/test-smoke-image.sh IMAGE
set -euo pipefail

image="${1:?usage: test-smoke-image.sh IMAGE}"
here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
bad="paneloom-smoke-writer-$$:test"
cleanup() {
  docker rmi -f "$bad" >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT

fail() {
  echo "smoke test test FAILED: $1" >&2
  exit 1
}
pass() { echo "ok  $1"; }
leftovers() { { docker ps -a --format '{{.Names}}'; docker network ls --format '{{.Name}}'; } | grep '^paneloom-smoke-' | sort || true; }

# an image that writes to /app before it starts
cat > "$tmp/wrapper.mjs" <<'JS'
import { writeFileSync } from "node:fs";
writeFileSync("/app/written-at-start", "x");
await import("/app/dist/cli.js");
JS
printf 'FROM %s\nCOPY wrapper.mjs /wrapper.mjs\nENTRYPOINT ["/nodejs/bin/node", "/wrapper.mjs"]\n' "$image" > "$tmp/Dockerfile"
docker build -q -t "$bad" "$tmp" >/dev/null || fail "build the writer image"

before="$(leftovers)"
if out="$(bash "$here/smoke-image.sh" "$bad" 2>&1)"; then fail "the smoke test accepted an image that writes to /app"; fi
echo "$out" | grep -q 'smoke test FAILED: ' || fail "the output does not name the failed check: $out"
pass "fails on an image that writes to /app and names the check"
[ "$(leftovers)" = "$before" ] || fail "containers or networks left behind after a failure"
pass "leaves nothing behind after a failure"

if bash "$here/smoke-image.sh" "paneloom-does-not-exist:none" >/dev/null 2>&1; then fail "the smoke test accepted a missing image"; fi
[ "$(leftovers)" = "$before" ] || fail "containers or networks left behind for a missing image"
pass "fails for a missing image and cleans up"

echo "smoke test test passed"
