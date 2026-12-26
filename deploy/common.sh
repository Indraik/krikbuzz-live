#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
umask 077

if [[ ! -f .env.production || -L .env.production ]]; then
    echo 'Create .env.production as a private regular file first.' >&2
    exit 1
fi
if [[ $(stat -c '%a' .env.production) != 600 ]]; then
    echo 'Run chmod 600 .env.production first.' >&2
    exit 1
fi

compose() {
    sudo docker compose --env-file .env.production -f compose.yaml "$@"
}

# Read only the validated hostname back. Never source dotenv or print resolved secrets.
preflight() {
    PUBLIC_HOST=$(compose config --format json | python3 deploy/check-config.py)
    export PUBLIC_HOST
}

build_images() {
    # Avoid simultaneous Java and Vite builds on the small VM.
    compose build --pull backend
    compose build --pull caddy
    compose run --rm --no-deps --entrypoint caddy caddy validate --config /etc/caddy/Caddyfile
}

verify() {
    compose ps
    python3 deploy/verify.py "$PUBLIC_HOST"
}
