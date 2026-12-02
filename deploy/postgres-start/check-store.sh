#!/bin/sh
# Entrypoint of the postgres service. Refuses to start on a volume that holds a cluster of another major and no
# cluster of this one: the official image would run initdb into a new directory and start empty, with no error.
# Reads the volume, writes nothing. The major must equal the tag of the image in deploy/compose.yaml (a test checks it).
set -eu

want=19
root=/var/lib/postgresql

if [ ! -f "$root/$want/docker/PG_VERSION" ]; then
  found=""
  if [ -f "$root/PG_VERSION" ]; then
    found="$(cat "$root/PG_VERSION")"
  else
    for f in "$root"/*/docker/PG_VERSION; do
      if [ -f "$f" ]; then found="$(cat "$f")"; fi
    done
  fi
  if [ -n "$found" ]; then
    section="Upgrading the store from PostgreSQL 18 to $want\" (scripts/upgrade-store.sh)"
    if [ "${found%%.*}" -lt 18 ] 2>/dev/null; then section="Upgrading from PostgreSQL 17 to 18\""; fi
    echo "paneloom: the pgdata volume holds a PostgreSQL $found store and this stack runs PostgreSQL $want. Nothing was changed. To upgrade, see deploy/README.md \"$section." >&2
    exit 1
  fi
fi
exec docker-entrypoint.sh "$@"
