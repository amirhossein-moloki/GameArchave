# Deployment, Caddy HTTPS, Backup & Recovery Guide

## 1. Build Release Binary

```bash
cargo build --release
```

The stripped release binary is produced at `target/release/phonepro`.

---

## 2. Native Linux Deployment with `systemd`

Create a dedicated system user and directory:

```bash
sudo useradd --system --no-create-home --shell /usr/sbin/nologin phonepro
sudo mkdir -p /opt/phonepro/uploads
sudo cp target/release/phonepro /opt/phonepro/
sudo cp -r static /opt/phonepro/
sudo chown -R phonepro:phonepro /opt/phonepro
```

Create `/etc/phonepro.env` (restrict permissions with `chmod 600`):

```env
BIND_ADDR=127.0.0.1:8080
DATABASE_URL=sqlite:///opt/phonepro/phonepro.db?mode=rwc
UPLOADS_DIR=/opt/phonepro/uploads
COOKIE_SECURE=true
TRUST_PROXY_HEADERS=true
DB_MAX_CONNECTIONS=5
CACHE_TTL_SECS=300
CACHE_MAX_ENTRIES=64
MAX_IMAGE_BYTES=10485760
MAX_VIDEO_BYTES=157286400
# Set only on first boot to seed the initial Super Admin, then remove:
# INITIAL_SUPER_ADMIN_USER=superadmin
# INITIAL_SUPER_ADMIN_PASSWORD=ChangeMeToAStrongPassword!
```

Create `/etc/systemd/system/phonepro.service`:

```ini
[Unit]
Description=PhonePro PlayStation Game Catalog & CMS
After=network.target

[Service]
Type=simple
User=phonepro
Group=phonepro
WorkingDirectory=/opt/phonepro
EnvironmentFile=/etc/phonepro.env
ExecStart=/opt/phonepro/phonepro
Restart=on-failure
RestartSec=3

# Resource & security hardening (1 CPU / 1 GB RAM target)
MemoryMax=256M
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/opt/phonepro

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now phonepro
```

---

## 3. Caddy Reverse Proxy (Automatic HTTPS)

In `/etc/caddy/Caddyfile`:

```caddyfile
example.com {
    encode gzip zstd
    reverse_proxy 127.0.0.1:8080
}
```

Reload Caddy (`sudo systemctl reload caddy`). Caddy automatically provisions and renews TLS certificates via ACME and forwards `X-Forwarded-Proto` / `X-Forwarded-For` to `phonepro`.

---

## 4. Backup & Recovery (SQLite + Media)

Because SQLite runs in **WAL mode** and media files live in `/opt/phonepro/uploads`, back up **both** consistently:

### Backup
```bash
BACKUP_DIR="/var/backups/phonepro/$(date +%F_%H%M)"
mkdir -p "$BACKUP_DIR"

# Hot WAL-safe SQLite snapshot (consistent even while the app is serving reads/writes)
sqlite3 /opt/phonepro/phonepro.db ".backup '$BACKUP_DIR/phonepro.db'"

# Synchronize uploaded media files
rsync -a /opt/phonepro/uploads/ "$BACKUP_DIR/uploads/"
```

### Restore
```bash
sudo systemctl stop phonepro
cp "$BACKUP_DIR/phonepro.db" /opt/phonepro/phonepro.db
rm -f /opt/phonepro/phonepro.db-wal /opt/phonepro/phonepro.db-shm
rsync -a --delete "$BACKUP_DIR/uploads/" /opt/phonepro/uploads/
sudo chown -R phonepro:phonepro /opt/phonepro
sudo systemctl start phonepro
```
