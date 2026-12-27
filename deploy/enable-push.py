"""Initialize Web Push once from the repository root. Never print key material."""
import base64
import os
from pathlib import Path
import re
import stat
import subprocess
import tempfile

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec


def encode(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=")


def main():
    path = Path(".env.production")
    if path.is_symlink() or not path.is_file() or stat.S_IMODE(path.stat().st_mode) != 0o600:
        raise SystemExit("Expected a private regular .env.production with mode 600.")
    if subprocess.run(["git", "check-ignore", "-q", str(path)]).returncode:
        raise SystemExit("Production file must be ignored and untracked.")

    raw = path.read_bytes()
    kept = []
    seen = set()
    for line in raw.splitlines(keepends=True):
        match = re.match(rb"^\s*(?:export\s+)?(WEB_PUSH_ENABLED|VAPID_PUBLIC_KEY|VAPID_PRIVATE_KEY|VAPID_SUBJECT)\b", line)
        if not match:
            kept.append(line)
            continue
        name = match[1]
        allowed = (b"=", b"=false") if name == b"WEB_PUSH_ENABLED" else (b"=",)
        if name in seen or line[match.end():].strip() not in allowed:
            raise SystemExit("Existing or ambiguous push settings. Preserve them and review manually.")
        seen.add(name)

    email = input("Monitored contact email for VAPID (no mailto prefix): ").strip()
    if not re.fullmatch(r"[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", email):
        raise SystemExit("Invalid contact email.")

    key = ec.generate_private_key(ec.SECP256R1())
    public = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    private = key.private_numbers().private_value.to_bytes(32, "big")
    content = b"".join(kept)
    if content and not content.endswith(b"\n"):
        content += b"\n"
    content += (b"WEB_PUSH_ENABLED=true\nVAPID_PUBLIC_KEY=" + encode(public)
                + b"\nVAPID_PRIVATE_KEY=" + encode(private)
                + b"\nVAPID_SUBJECT=mailto:" + email.encode() + b"\n")

    # Atomic replacement in the same directory using an ignored 0600 staging file.
    with tempfile.NamedTemporaryFile(dir=".", prefix=".env.production.", delete=False) as tmp:
        temp = Path(tmp.name)
        try:
            tmp.write(content)
            tmp.flush()
            os.fsync(tmp.fileno())
            if path.read_bytes() != raw:
                raise SystemExit("Environment changed. Aborting.")
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)
    print("Push enabled. Reuse this production environment across deployments.")


if __name__ == "__main__":
    main()
