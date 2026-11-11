#!/usr/bin/env bash
# Tests scripts/restore-test.sh itself: it must fail on a missing dump, an empty dump and a truncated dump, and name the
# failed check; pass on a good dump; and leave no container behind in any case.
# Usage: scripts/test-restore-test.sh   (needs docker, node, jq, curl and the built backend)
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

fail() {
  echo "restore test test FAILED: $1" >&2
  exit 1
}
pass() { echo "ok  $1"; }
leftovers() { docker ps -a --format '{{.Names}}' | grep '^paneloom-restore-' | sort || true; }
before="$(leftovers)"

# a good dump, made by the script itself
RESTORE_TEST_KEEP_DUMP="$tmp/good.dump" bash "$here/restore-test.sh" >/dev/null 2>&1 || fail "the script failed on a good run"
[ -s "$tmp/good.dump" ] || fail "no dump was kept"
pass "passes on a good run"
[ "$(leftovers)" = "$before" ] || fail "containers left behind after a good run"
pass "leaves nothing behind after a good run"

bash "$here/restore-test.sh" "$tmp/good.dump" >/dev/null 2>&1 || fail "the script failed on a good given dump"
pass "passes on a good given dump"

must_fail() { # name, then the arguments of the script
  local name="$1" out
  shift
  if out="$(bash "$here/restore-test.sh" "$@" 2>&1)"; then fail "the script accepted $name"; fi
  echo "$out" | grep -q 'restore test FAILED: ' || fail "the output for $name does not name the failed check: $out"
  pass "fails on $name and names the check"
  [ "$(leftovers)" = "$before" ] || fail "containers left behind after $name"
  pass "leaves nothing behind after $name"
}

must_fail "a missing dump" "$tmp/does-not-exist.dump"
: >"$tmp/empty.dump"
must_fail "an empty dump" "$tmp/empty.dump"
head -c "$(($(wc -c <"$tmp/good.dump") / 2))" "$tmp/good.dump" >"$tmp/truncated.dump"
must_fail "a truncated dump" "$tmp/truncated.dump"
printf 'this is not a dump\n' >"$tmp/garbage.dump"
must_fail "a file that is not a dump" "$tmp/garbage.dump"

echo "restore test test passed"
