# Krikbuzz Live on one Azure Linux VM

This is a manual runbook for an existing Ubuntu Server 24.04 LTS x64 VM with 2 vCPUs, 4 GB RAM, a persistent OS disk and a static public IPv4 address. The commands below run on that VM except where marked. No Azure resources are provisioned by this repository.

Caddy serves React and proxies /api and /ws to one Spring Boot process. PostgreSQL 18 holds all match data, migrations and daily AI counters. A separate Redis profile is off and unused. The VM is a single point of failure. Save backups outside it.

## 1. Set DNS and network access

1. In Azure Portal open **Virtual machines**, select the VM and click its public IP address. Open **Configuration**, set a unique **DNS name label**, and save. Copy the exact DNS name Azure displays, including any generated scope suffix. See [Azure public DNS instructions](https://learn.microsoft.com/en-us/azure/virtual-machines/create-fqdn).
2. In the VM network security group, allow inbound TCP 22 from your administrator public IP only. Allow inbound TCP 80 and 443 from the Internet. Keep 5432, 6379, 8080, 9080 and Caddy administration ports closed. UDP 443 is optional for HTTP/3 and is not published here. Leave outbound DNS and HTTPS available for downloads, ACME and providers.
3. If a host firewall is active, check its rules before changing SSH access. Docker-published ports can bypass UFW rules. Limit published ports in Compose and enforce ingress in Azure. Avoid stale AAAA records pointing elsewhere.

From your **local** Bash terminal enter the actual hostname, SSH username and key path. Check the host key fingerprint against the VM before accepting the first connection.

```bash
read -rp 'Azure DNS hostname: ' HOST
read -rp 'VM administrator username: ' VM_USER
read -rp 'Path to the private SSH key: ' KEY
chmod 600 "$KEY"
ssh -i "$KEY" "$VM_USER@$HOST"
```

On the **VM**, confirm the OS, memory, disk and DNS. Compare the returned address with the public IPv4 in Azure. Wait for DNS propagation before starting Caddy.

```bash
cat /etc/os-release
uname -m
free -h
df -h /
read -rp 'Azure DNS hostname: ' HOST
getent ahostsv4 "$HOST"
```

## 2. Install Docker Engine and the Compose plugin

Use a clean VM. If another container engine or conflicting distribution packages already manage workloads, review the [official Ubuntu installation guide](https://docs.docker.com/engine/install/ubuntu/) before proceeding. These commands configure Docker's signed apt repository for Ubuntu Noble amd64.

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git openssl python3
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<'EOF'
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: noble
Components: stable
Architectures: amd64
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker version
sudo docker compose version
sudo docker buildx version
```

The scripts call sudo for Docker. Run the scripts as the regular VM user. Docker access gives host-level privileges. Review changes to the repository before running scripts.

## 3. Clone and configure

The GitHub branch must contain the Phase 9 files before cloning. For a private repository use an authorized GitHub credential helper or SSH access. Never embed a token in the URL.

```bash
cd "$HOME"
git clone https://github.com/Indraik/krikbuzz-live.git
cd krikbuzz-live
git rev-parse HEAD
test -f compose.yaml
chmod 644 deploy/init-app.sh
```

Create the private environment once. The following block refuses to overwrite an existing file. It generates two independent database passwords and a standard Base64 JWT signing key from 32 random bytes, equivalent to running `openssl rand -base64 32`. The credentials go straight into the private file. Use the hostname alone, without https://, port or trailing slash.

```bash
read -rp 'Azure DNS hostname: ' HOST
bash deploy/configure.sh "$HOST"
chmod 600 .env.production
git check-ignore .env.production
nano .env.production
```

In nano, optionally fill provider keys or all three admin fields. Save with Ctrl+O, Enter and Ctrl+X. Single-quote literal values containing dollar signs or hash characters. Leave the two generated references to POSTGRES_DB and PUBLIC_HOST unquoted so Compose expands them. Do not source this file. Do not print unfiltered Compose configuration, inspect container environments in shared output, commit backups or put private values in VITE_ variables. Store a protected copy of the settings off-VM.

| Settings | Use |
| --- | --- |
| PUBLIC_HOST | Required Azure DNS name for Caddy and CORS |
| POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD | Bootstrap database, administrative role and unique password |
| DB_URL, DB_USERNAME, DB_PASSWORD | JDBC URL using postgres:5432, separate app role and unique password |
| JWT_SECRET, JWT_EXPIRATION_SECONDS | Stable signing secret and positive token lifetime, default 86400 seconds |
| CORS_ALLOWED_ORIGINS | Exact https:// origin derived from PUBLIC_HOST |
| ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME | Optional insert-only bootstrap. Leave all blank or supply all three. Clear and recreate the backend after provisioning |
| SIMULATOR_ENABLED, SIMULATOR_INTERVAL_MS | Keep true and 2500 for the always-live demo |
| GROQ_API_KEY, GROQ_MODEL | Optional Groq key, default model openai/gpt-oss-20b |
| GEMINI_API_KEY, GEMINI_MODEL | Optional Gemini key, default model gemini-3.6-flash |
| AI_MODERATION_ENABLED, AI_TIMEOUT_MS | Keep true for chat, timeout 4000 ms per provider |
| GROQ_RPM, GROQ_RPD | Default 8 per minute and 80 per UTC day |
| GEMINI_RPM, GEMINI_RPD | Default 4 per minute and 20 per UTC day |
| AI_CHAT_CONCURRENCY, AI_ASK_CONCURRENCY, AI_BACKGROUND_CONCURRENCY | Production worker caps of 4, 2 and 1 |

## 4. Initial launch

```bash
cd "$HOME/krikbuzz-live"
sudo docker compose --env-file .env.production config --quiet
bash deploy/deploy.sh
```

The script validates private settings, pulls PostgreSQL, builds the images sequentially, validates Caddy, starts services and waits for health. PostgreSQL initialization creates the non-superuser app role only on an empty cluster. Spring runs Flyway with that role and resumes demo scoring. Caddy handles [automatic certificate renewal and HTTP redirection](https://caddyserver.com/docs/automatic-https) and [WebSocket upgrades](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy).

The fixed Compose project name is krikbuzz-live. Keep it unchanged. The postgres:18.7-bookworm volume mounts **/var/lib/postgresql**. The [official PostgreSQL image](https://hub.docker.com/_/postgres) uses /var/lib/postgresql/18/docker inside that mount. Caddy persists /data and /config. The internal data network has no published database ports. Only the web bridge has outbound access for the backend and proxy.

## 5. Check HTTPS, WSS and logs

```bash
cd "$HOME/krikbuzz-live"
HOST=$(sudo docker compose --env-file .env.production exec -T caddy printenv PUBLIC_HOST)
sudo docker compose --env-file .env.production ps
curl -sSI "http://$HOST/"
curl -fsS "https://$HOST/api/health"
curl -fsS "https://$HOST/api/matches/demo/scorecard"
bash deploy/health.sh
sudo docker compose --env-file .env.production logs --tail=80 postgres backend caddy
```

Expect an HTTP redirect to HTTPS, health JSON with status ok, and a scorecard with increasing lastSeq. The Python health probe verifies the TLS chain, React route fallback, API responses and a WSS upgrade. It requests the last recorded sequence minus one and checks that the returned ball has the expected sequence and match ID. No login or write is required. From an external browser open the HTTPS address, then Developer Tools → Network → WS. Check status 101 for /ws and new ball frames every few seconds. A successful local probe alone cannot establish access from other networks.

## 6. Back up and update

```bash
cd "$HOME/krikbuzz-live"
bash deploy/backup.sh
ls -lh backups/
```

The script writes a custom-format pg_dump through the running database container. It checks the archive catalogue before renaming the private partial file to a timestamped .dump. A catalogue check cannot establish that a restore will succeed. Copy completed backups over a secure channel to separate encrypted storage. Keep the environment and role information separately. Test restoration into an isolated fresh database with matching roles before relying on it. Never experiment on the live database.

From the **local** Bash terminal with the earlier SSH variables, copy an archive by its actual filename.

```bash
read -rp 'Completed .dump filename: ' ARCHIVE
umask 077
scp -i "$KEY" "$VM_USER@$HOST:krikbuzz-live/backups/$ARCHIVE" .
```

For an **application update** on the VM, review the incoming changes and any new environment settings. If the checkout has local changes, resolve them before pulling.

```bash
cd "$HOME/krikbuzz-live"
git status --short
git rev-parse HEAD
git fetch origin main
git diff --stat HEAD..origin/main
git diff HEAD..origin/main -- deploy compose.yaml backend/Dockerfile frontend/Dockerfile frontend/Caddyfile .env.production.example
git merge --ff-only origin/main
bash deploy/update.sh
```

The update script backs up first, builds and validates before replacing the backend and Caddy, and leaves PostgreSQL running. A short interruption is possible. A failed post-update health check does not automatically reverse a migration. Inspect logs before proceeding. Use a prior compatible application version only after reviewing schema compatibility. Plan database image changes separately. Never delete volumes, prune persistent data or switch PostgreSQL major versions in place. Changing the environment file alone does not change existing database passwords.

## 7. Restart recovery

Before an approved maintenance reboot record the session and sequence. Skip the reboot if you only want to inspect health.

```bash
cd "$HOME/krikbuzz-live"
sudo docker compose --env-file .env.production exec -T postgres sh -ec 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT id,last_seq FROM matches"'
sudo systemctl is-enabled docker
sudo reboot
```

Reconnect with SSH, return to the repository and repeat the sequence query and `bash deploy/health.sh`. Docker restarts previously running containers under unless-stopped. PostgreSQL may take time to recover. The backend retries via its restart policy, resumes the persisted session and schedules the next delivery. A new session after normal innings completion is expected. The sequence should never go backwards. If containers were deliberately stopped, start the existing stack with `sudo docker compose --env-file .env.production up -d --no-build --wait`.

## 8. Costs, resource limits and common errors

- Java has a 1536 MiB container limit and a 55% maximum heap target. PostgreSQL has 1 GiB and Caddy 256 MiB. Redis would use up to 128 MiB. Keep the default profile for this VM. Build stages consume extra memory. Check `sudo docker stats --no-stream`, `free -h` and `df -h /` if a build exits 137. Logs rotate after three 10 MiB files per service. Database history, local backups and image caches still grow.
- The [Groq limits table](https://console.groq.com/docs/rate-limits) lists 10 RPM and 100 RPD for the requested free model. Verify your actual account and Gemini quotas. Default daily allowances split Groq into 40 chat, 20 questions and 20 background attempts, and Gemini into 10, 5 and 5. Failed calls count. V6 counters persist by UTC date. Rolling minute windows and cooldowns reset on process restart. HTTP 429 triggers a cooldown and fallback. Setting either cap to zero disables that provider. No script enables billing. A key attached to a paid plan may incur charges.
- With both providers absent or unavailable, chat needing a model returns 503. Locally rejected abuse still returns 422. Commentary uses cached verified wording or factual fallback. Summaries use deterministic highlights and supported questions can use recorded facts. Scoring continues.
- For certificate errors check public DNS, the system clock, Azure ingress, host firewall and conflicting listeners with `sudo ss -ltnp`. Leave Caddy data intact. After correcting external DNS, rerun health checks. For WSS errors check the exact HTTPS origin and the browser's /ws URL.
- For database login failures check the original role names and secrets. Initialization scripts only run on an empty cluster. If setup was interrupted, inspect logs and role ownership before repair. Never reset the database to solve an authentication or Flyway error.
- If health checks fail after an initial launch, inspect `sudo docker compose --env-file .env.production ps -a`. Resolve the cause and use the update script for application configuration changes. Docker health status alone does not restart an unhealthy running container.
- The optional Redis profile only supplies an isolated container. There is no Redis integration or multi-instance fan-out in this phase.

## 9. Phase 11 wicket alerts

Deploy a revision containing both the Phase 11 backend and the production service worker. The application expects unpadded base64url P-256 keys and exposes the public key at `GET /api/notifications/vapid-public-key`. The deployment wiring alone cannot add these features. Existing installations default to push off.

### One-time production setup

On the VM, after section 3, use the existing checkout and its ignored `.env.production`. Never copy the example over a configured file. Keep the same Compose project and volumes. Do not run `down -v`. Avoid shell tracing, printing resolved Compose config or sharing env files, push endpoints or tokens.

```bash
cd "$HOME/krikbuzz-live"
git check-ignore .env.production
chmod 600 .env.production
sudo apt-get install -y python3-cryptography
/usr/bin/python3 deploy/enable-push.py
sudo docker compose --env-file .env.production config --quiet
```

Run the helper once as the checkout owner. Enter a monitored email address. It sets WEB_PUSH_ENABLED=true, stores a fresh VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY and sets VAPID_SUBJECT to a mailto URI. It refuses existing keys or a populated subject. If already configured, skip generation and verify those four fields privately. Reuse the pair across restarts and releases. Changing the key may require users to unsubscribe and subscribe again. Only the public key goes to browsers. Never put private credentials in Vite, Git, cloud-init or image build arguments.

For first launch use section 4. For a running stack use `bash deploy/update.sh` after bringing the reviewed code into the checkout as in section 6. This backs up PostgreSQL and updates the backend and Caddy, which serves the frontend. A container restart alone does not refresh environment settings. Expect a brief reconnect. Keep only Caddy ports 80 and 443 published. Allow outbound HTTPS to browser push services. No inbound push port is needed.

### Test a real notification

1. Run `bash deploy/health.sh`. In a normal Chrome or Edge profile open the deployed HTTPS origin, sign in and open the live demo match. Confirm the production worker is active and controlling the page in DevTools → Application → Service Workers. Reload once if necessary.
2. Open the bell and click **Enable wicket alerts**, grant site and OS notification permission, and confirm the public-key request and subscription save succeed in Network. Expect `enabled: true` and a nonempty `publicKey` in the key response and a 2xx for `POST /api/matches/demo/notifications/subscribe`. Do not copy subscription payloads into logs.
3. Minimize the subscribed window, keeping the browser running. Watch the same match in another profile without alerts. Wait for an actual simulator delivery with `wicket: true`. Record the match and sequence. Check for one matching OS notification, click it and verify Krikbuzz opens (the backend payload targets `/`). A synthetic DevTools push only exercises the worker.
4. Reload the subscribed profile and confirm alerts remain enabled. Following the next normal backend redeploy, repeat without resubscribing. Click **Disable wicket alerts**, confirm `POST /api/matches/demo/notifications/unsubscribe` succeeds and verify no alert for the next new wicket.
5. If delivery fails, check HTTPS, worker version, notification permissions, focus mode, subscription response, backend send status and outbound HTTPS. A 404 on the public-key endpoint warrants checking the deployed backend revision and Caddy routing. Check VAPID pairing and subject for 401/403, and resubscribe for expired push endpoints (404/410). Keep diagnostics redacted.

To pause delivery, change only WEB_PUSH_ENABLED to false in the private file and run the update script. Keep the keys for re-enabling.
