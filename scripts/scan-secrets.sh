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
revs=$(git rev-list --all)
found=$(mktemp)
trap 'rm -f "$found"' EXIT

# scan KIND REGEX [FILTER]: tree lines are "file:line:match", history lines "commit:file:line:match"
scan() {
  local kind=$1 re=$2 filter=${3:-}
  { git grep -I -o -n --untracked -E -e "$re" 2>/dev/null | sed 's/^/worktree:/'
    # shellcheck disable=SC2086
    [ -n "$revs" ] && git grep -I -o -n -E -e "$re" $revs 2>/dev/null
  } | while IFS=: read -r ref file _ match; do
    if [ -n "$filter" ]; then
      pw=${match#*://}; pw=${pw#*:}; pw=${pw%@}
      case $pw in '$'*) continue ;; esac
      printf '%s\n' "$allowed" | grep -Fxq -- "$pw" && continue
    fi
    # worktree lines have no commit field: the first field is our marker, so the file is the next one
    echo "$kind|$file|$ref"
  done >>"$found"
}

for k in "${kinds[@]}"; do scan "${k%%|*}" "${k#*|}"; done
scan "URL with password" "$url_re" filter

if [ -s "$found" ]; then
  # lines arrive newest first, so the last one per kind and file is the oldest commit
  awk -F'|' '{ a[$1 FS $2] = $3 } END { for (k in a) { split(k, p, FS); print "finding: " p[1] " in " p[2] " at " a[k] } }' "$found" | sort
  exit 1
fi
echo "scan-secrets: no findings"
