#!/usr/bin/env bash
# Checks an SPDX JSON software bill of materials: valid JSON, a document id, an SPDX version and at least one package.
# Usage: scripts/check-sbom.sh FILE
set -euo pipefail

file="${1:?usage: check-sbom.sh FILE}"
fail() {
  echo "sbom check FAILED: $1" >&2
  exit 1
}

[ -s "$file" ] || fail "the file is missing or empty"
jq -e . "$file" >/dev/null 2>&1 || fail "the file is not valid JSON"
jq -e '.SPDXID == "SPDXRef-DOCUMENT"' "$file" >/dev/null || fail "no SPDXID of the document"
jq -e '(.spdxVersion // "") | startswith("SPDX-")' "$file" >/dev/null || fail "no spdxVersion"
jq -e '(.packages // []) | length > 0' "$file" >/dev/null || fail "no packages listed"
echo "ok  $(jq -r '.spdxVersion' "$file"), $(jq -r '.packages | length' "$file") packages"
