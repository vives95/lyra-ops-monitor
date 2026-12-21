# Lyra System Monitor: Self-Hosting Guide

This app is a standalone server telemetry and maintenance dashboard designed to run on private infrastructure (LAN or WireGuard/Tailscale mesh VPN). It uses TOTP two-factor authentication configured via environment variables.

## 1. Prerequisites
- Node.js 22+ or Docker installed on your host.
- Private network access (LAN, WireGuard, or Tailscale) — do not expose unencrypted HTTP directly to the public internet.

## 2. Setting up TOTP Authentication
1. Generate a Base32 TOTP secret (e.g. `node -e "console.log(require('speakeasy').generateSecret().base32)"`).
2. Add it to `.env` as `LYRA_MFA_SECRET=<YOUR_BASE32_SECRET>`.
3. Open your authenticator app, tap **+** -> **Enter a setup key**, and enter the exact Base32 secret from `LYRA_MFA_SECRET`.

## 3. Running with Docker Compose
```bash
cp .env.example .env
# Set LYRA_MFA_SECRET in .env
docker compose up --build -d
```

### Privacy & Data Isolation
- **Local Telemetry:** Host metrics (CPU, RAM, thermals, storage) are collected locally via `systeminformation`.
- **Local Database:** Schedules and alert rules are stored locally in `./data/system.db` (SQLite).
- **Allowlisted Operations:** `/api/maintain` executes only explicitly allowlisted scripts in `LYRA_SCRIPTS_DIR` via `execFile` (no shell interpolation).
