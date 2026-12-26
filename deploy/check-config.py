"""Check private Compose settings from stdin without logging the rendered configuration."""
import base64
import binascii
import json
import re
import sys

services = json.load(sys.stdin)["services"]
host = services["caddy"]["environment"]["PUBLIC_HOST"]
db = services["postgres"]["environment"]
app = services["backend"]["environment"]

if len(host) > 253 or "." not in host or any(
    not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part) for part in host.split(".")
):
    sys.exit("Use a lowercase public DNS hostname without scheme, path or port.")
if app["CORS_ALLOWED_ORIGINS"] != "https://" + host:
    sys.exit("Set CORS_ALLOWED_ORIGINS to the exact public HTTPS origin.")
if app["DB_URL"] != "jdbc:postgresql://postgres:5432/" + db["POSTGRES_DB"]:
    sys.exit("DB_URL must use the postgres service and POSTGRES_DB.")
if db["POSTGRES_USER"] == app["DB_USERNAME"] or db["POSTGRES_PASSWORD"] == app["DB_PASSWORD"]:
    sys.exit("Use separate administrator and application database logins and passwords.")
try:
    if len(base64.b64decode(app["JWT_SECRET"], validate=True)) < 32:
        sys.exit("JWT_SECRET must decode to at least 32 bytes.")
except (ValueError, binascii.Error):
    sys.exit("Invalid JWT_SECRET encoding.")
admin = [app[k].strip() for k in ("ADMIN_EMAIL", "ADMIN_PASSWORD", "ADMIN_NAME")]
if any(admin) and not all(admin):
    sys.exit("Supply all three ADMIN values or leave all blank.")
print(host)
