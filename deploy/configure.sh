#!/usr/bin/env bash
# One-time local setup on the VM. Never print or overwrite credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
host=${1:?Usage: bash deploy/configure.sh your.public.hostname}
if [[ ! $host =~ ^[a-z0-9][a-z0-9.-]*\.[a-z][a-z0-9-]*$ ]]; then
    echo 'Use a lowercase DNS name without a scheme, port or path.' >&2
    exit 1
fi
if [[ -e .env.production || -L .env.production ]]; then
    echo 'Existing .env.production left unchanged.' >&2
    exit 1
fi
umask 077
set -C
owner_password=$(openssl rand -hex 32)
app_password=$(openssl rand -hex 32)
signing_key=$(openssl rand -base64 32)
while IFS= read -r line || [[ -n "$line" ]]; do
    case "$line" in
        PUBLIC_HOST=) printf 'PUBLIC_HOST=%s\n' "$host" ;;
        POSTGRES_PASSWORD=) printf 'POSTGRES_PASSWORD=%s\n' "$owner_password" ;;
        DB_PASSWORD=) printf 'DB_PASSWORD=%s\n' "$app_password" ;;
        JWT_SECRET=) printf 'JWT_SECRET=%s\n' "$signing_key" ;;
        *) printf '%s\n' "$line" ;;
    esac
done < .env.production.example > .env.production
echo 'Created private .env.production. Set optional provider and admin values before launch.'
