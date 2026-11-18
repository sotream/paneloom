#!/usr/bin/env bash
# Scans the working tree (tracked and untracked, not ignored) and the whole git history for credential shapes:
# private key headers, cloud and token prefixes, and URLs that carry a password.
# Prints the kind, the file and the commit, never the matched text. Exit 1 on any finding.
# A URL password listed in scripts/scan-secrets.allow (override with SCAN_ALLOW) is not a finding, and neither is a
# variable reference ($VAR, ${VAR}), which carries no secret. One finding per kind and file, at its oldest commit.
# This is a floor, not a guarantee: it only knows these shapes.
set -u
cd "$(git rev-parse --show-toplevel)" || exit 2
allow=${SCAN_ALLOW:-$(dirname "$0")/scan-secrets.allow}

declare -a kinds=(
  "private key|-----BEGIN [A-Z ]*PRIVATE KEY-----"
  "AWS access key|(AKIA|ASIA)[0-9A-Z]{16}"
  "GitHub token|(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})"
  "Slack token|xox[abprs]-[A-Za-z0-9-]{10,}"
)
url_re='[A-Za-z][A-Za-z0-9+.-]*://[^/[:space:]:@]+:[^/[:space:]@]+@'

allowed=$(grep -v '^[[:space:]]*\(#\|$\)' "$allow" 2>/dev/null | awk '{print $1}')
found=$(mktemp)
added=$(mktemp)
hits=$(mktemp)
trap 'rm -f "$found" "$added" "$hits"' EXIT

# One pass over the whole history: every line each commit (merges included, against each parent) added, as
# "commit<TAB>file<TAB>text", newest first. A secret that is in some commit was added by one, so this sees
# the same set as grepping every tree, without one git grep of a full tree per commit.
tab=$(printf '\t')
# Git settings that change what log -p shows are pinned: root commits shown, no path prefixes, no quoting, no rename pairing
# (a rename is then a delete plus an add, so the new path is credited too).
if [ "$(git rev-parse --is-shallow-repository 2>/dev/null)" = true ]; then
  echo "scan-secrets: WARNING shallow repository: history below the boundary is NOT scanned" >&2
fi
git_log() {
  git -c log.showRoot=true -c diff.noprefix=false -c diff.mnemonicPrefix=false -c core.quotePath=false -c diff.renames=false \
    log --all -m -p -U0 --no-color --no-ext-diff --no-textconv --no-relative --format='@@commit %H'
}
rawlog=$(mktemp)
trap 'rm -f "$found" "$added" "$hits" "$rawlog"' EXIT
if ! git_log >"$rawlog"; then
  echo "scan-secrets: git log failed; the history was not scanned" >&2
  exit 2
fi
awk -v t="$tab" '
  /^@@commit / { c = $2; hdr = 0; next }
  /^diff --git / { hdr = 1; f = ""; next }
  hdr && /^\+\+\+ / { f = ($0 == "+++ /dev/null") ? "" : substr($0, 7); next }
  /^@@ / { hdr = 0; next }
  !hdr && f != "" && /^\+/ { print c t f t substr($0, 2) }
' "$rawlog" >"$added"
if [ ! -s "$added" ] && [ -n "$(git rev-list --all 2>/dev/null | head -n 1)" ]; then
  echo "scan-secrets: the history produced no added lines; refusing to report no findings" >&2
  exit 2
fi

# scan KIND REGEX [FILTER]: reads "ref<TAB>file<TAB>match" lines, ref being a commit or "worktree"
scan() {
  local re=$2
  git grep -I -o -n --untracked -E -e "$re" 2>/dev/null | sed -E "s/^([^:]*):[0-9]+:/worktree${tab}\\1${tab}/"
  # grep -n -o gives "N:match"; the awk joins N back to the commit and file of line N of $added
  grep -a -n -o -E -e "$re" "$added" 2>/dev/null >"$hits"
  awk -v t="$tab" '
    FILENAME == ARGV[1] { n = index($0, ":"); l = substr($0, 1, n - 1); m[l] = (m[l] == "" ? "" : m[l] "\n") substr($0, n + 1); next }
    FNR in m { split($0, p, t); k = split(m[FNR], ms, "\n"); for (i = 1; i <= k; i++) print p[1] t p[2] t ms[i] }
  ' "$hits" "$added"
}
filter_scan() {
  local kind=$1 re=$2 filter=${3:-} ref file match pw
  scan "$kind" "$re" | while IFS=$tab read -r ref file match; do
    if [ -n "$filter" ]; then
      pw=${match#*://}; pw=${pw#*:}; pw=${pw%@}
      case $pw in '$'*) continue ;; esac
      printf '%s\n' "$allowed" | grep -Fxq -- "$pw" && continue
    fi
    echo "$kind|$file|$ref"
  done >>"$found"
}

for k in "${kinds[@]}"; do filter_scan "${k%%|*}" "${k#*|}"; done
filter_scan "URL with password" "$url_re" filter

if [ -s "$found" ]; then
  # lines arrive newest first, so the last one per kind and file is the oldest commit
  awk -F'|' '{ a[$1 FS $2] = $3 } END { for (k in a) { split(k, p, FS); print "finding: " p[1] " in " p[2] " at " a[k] } }' "$found" | sort
  exit 1
fi
echo "scan-secrets: no findings"
