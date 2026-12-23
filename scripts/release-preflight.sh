#!/usr/bin/env bash
# The checks of the release workflow's `preflight` job, as a script that needs no GitHub and no network, so it can be tested.
# Usage: TAG=v1.2.3 EVENT_NAME=push GITHUB_SHA=<sha> scripts/release-preflight.sh [REPO_DIR]
#   TAG            the tag (the pushed tag, or the dispatch input); reaches this script only through the environment
#   EVENT_NAME     push or workflow_dispatch; GITHUB_SHA is the commit of a push, GITHUB_REF the ref a dispatch ran on
#   OUTPUT_FILE    where "name=value" lines go (the job passes $GITHUB_OUTPUT; default: standard output)
#   NOTES_FILE     where the CHANGELOG section of the version is written (default: release-notes.md in the current directory)
# The caller has already fetched origin/main and the tags (with the token header); this script only reads the local repository.
# Any failure exits 1 with a message, before a job with a write right starts.
set -euo pipefail

repo="${1:-.}"
tag="${TAG:?TAG is not set}"
event="${EVENT_NAME:-workflow_dispatch}"
out="${OUTPUT_FILE:-/dev/stdout}"
notes="${NOTES_FILE:-release-notes.md}"
workflow="${WORKFLOW_FILE:-.github/workflows/release.yaml}"
g() { git -C "$repo" "$@"; }
fail() {
  echo "release preflight FAILED: $1" >&2
  exit 1
}

# on a dispatch the workflow file that runs is the one of the ref it was started on: only main
if [ "$event" = workflow_dispatch ]; then
  [ "${GITHUB_REF:-}" = refs/heads/main ] || fail "a manual run must be started on refs/heads/main (it was started on '${GITHUB_REF:-}')"
fi

# 1. SemVer with a v prefix. `v*` is only the trigger glob.
semver='^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$'
[[ "$tag" =~ $semver ]] || fail "the tag is not SemVer with a v prefix, pattern $semver"
version="${tag#v}"
core="${version%%-*}"
minor="${core%.*}"

# 2. the tag exists, and its commit
commit="$(g rev-parse --verify --quiet "refs/tags/$tag^{commit}")" || fail "the tag $tag does not exist"
if [ "$event" = push ]; then
  [ "$commit" = "${GITHUB_SHA:-}" ] || fail "the tag $tag points to $commit, not to the commit of the push '${GITHUB_SHA:-}'"
fi

# 3. the commit is on main
g rev-parse --verify --quiet refs/remotes/origin/main >/dev/null || fail "origin/main is not fetched"
g merge-base --is-ancestor "$commit" refs/remotes/origin/main || fail "the tag is not on main"

# 4. the changelog at that commit: ## [VERSION] - date directly below ## [Unreleased], with a body
changelog="$(g show "$commit:CHANGELOG.md" 2>/dev/null)" || fail "CHANGELOG.md does not exist at the tag"
# awk reads to the end on purpose: an early exit closes the pipe, and with pipefail a long changelog then ends the script with no message
section="$(printf '%s\n' "$changelog" | awk -v v="$version" '
  BEGIN { state = 0 }
  state == 0 { if ($0 == "## [Unreleased]") state = 1; next }
  state == 1 { if ($0 ~ /^[[:space:]]*$/) next
               if (index($0, "## [" v "] - ") == 1 && $0 ~ /^## \[.*\] - [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]$/) { state = 2; next }
               state = -1; next }
  state == 2 { if ($0 ~ /^## /) { state = 3; next } print }
  END { if (state != 2 && state != 3) print "@@NOSECTION" }
')"
if [ "$section" = "@@NOSECTION" ] || [[ "$section" == *@@NOSECTION ]]; then
  fail "CHANGELOG.md has no '## [$version] - YYYY-MM-DD' heading directly below '## [Unreleased]' (move the entries, nothing may stay under Unreleased)"
fi
[ -n "$(printf '%s' "$section" | tr -d '[:space:]')" ] || fail "the changelog section of $version is empty"
# GitHub refuses a release text over 125000 characters, and that would be found only after the image is published
[ "$(printf '%s' "$section" | wc -c)" -le 100000 ] || fail "the changelog section of $version is over 100000 bytes, too long for a GitHub release (shorten it)"
printf '%s\n' "$section" > "$notes"

# 5. which moving tags this version may take
prerelease=false
[[ "$version" != *-* ]] || prerelease=true
latest=false
latest_of_line=false
if [ "$prerelease" = false ]; then
  stable="$(g tag --list 'v*' | grep -E '^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$' || true)"
  top="$(printf '%s\n' "$stable" | sort -V | tail -n 1)"
  top_line="$(printf '%s\n' "$stable" | grep -E "^v${minor//./\\.}\.[0-9]+$" | sort -V | tail -n 1)"
  [ "$top" != "$tag" ] || latest=true
  [ "$top_line" != "$tag" ] || latest_of_line=true
fi

# 6. the commit time, so the same commit gives the same created label
created="$(g show -s --format=%cI "$commit")"

# 7. a placeholder digest or commit sha left in the workflow fails the release before anything is built
wf="$(g show "$commit:$workflow" 2>/dev/null)" || fail "$workflow does not exist at the tag"
if printf '%s\n' "$wf" | grep -Eq 'sha256:0{64}|@0{40}'; then
  fail "$workflow still holds a placeholder digest or commit sha (all zeros); the lead resolves them before a release"
fi

{
  echo "version=$version"
  echo "minor=$minor"
  echo "prerelease=$prerelease"
  echo "latest_of_line=$latest_of_line"
  echo "latest=$latest"
  echo "sha=$commit"
  echo "created=$created"
} >> "$out"
