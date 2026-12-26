#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/common.sh"
preflight
bash deploy/backup.sh
build_images
# Leave PostgreSQL and the three persistent volumes in place.
compose up -d --no-deps --no-build --wait --wait-timeout 300 backend
compose up -d --no-deps --no-build --wait --wait-timeout 120 caddy
verify
