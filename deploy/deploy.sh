#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/common.sh"
preflight
if [[ -n $(compose ps -aq postgres) ]]; then
    echo 'PostgreSQL container already exists. Inspect compose ps and use update.sh for app changes.' >&2
    exit 1
fi
compose pull postgres
build_images
compose up -d --no-build --wait --wait-timeout 300
verify
