#!/usr/bin/env bash
# The official Postgres entrypoint runs this only for a new cluster.
(
    set -euo pipefail
    psql -X --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set ON_ERROR_STOP=1 <<'SQL'
\getenv app_user DB_USERNAME
\getenv app_password DB_PASSWORD
BEGIN;
CREATE ROLE :"app_user" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
GRANT USAGE, CREATE ON SCHEMA public TO :"app_user";
COMMIT;
SQL
)
