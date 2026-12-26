#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/common.sh"
mkdir -p backups
partial=$(mktemp "backups/krikbuzz-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX.partial")
echo "Writing $partial"
compose exec -T postgres sh -ec 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$partial"
compose exec -T postgres pg_restore --list < "$partial" > /dev/null
archive=${partial%.partial}.dump
mv -n -- "$partial" "$archive"
[[ ! -e "$partial" ]] || exit 1
echo "Checked archive catalogue: $archive"
