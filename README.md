# Lyra System Monitor

A self-hosted Linux telemetry, maintenance automation, and TOTP-protected operations dashboard built with **TypeScript, React, Express, SQLite, and Bash**.

---

## Architecture

```mermaid
flowchart LR
    UI["React + Vite + Tailwind UI<br/>(Recharts Telemetry & Script Console)"] -->|Authorization: Bearer Token| API["Express API Gateway<br/>(TOTP Auth + Rate Limiter)"]
    API -->|systeminformation| Sensors["Host Telemetry<br/>(CPU, RAM, Temps, Disks, Docker)"]
    API -->|better-sqlite3| DB["SQLite Store<br/>(Schedules & Alert Rules)"]
    API -->|Allowlisted execFile| Scripts["Bash Ops Scripts<br/>(monitor, cache-purge, security-scan, db-vacuum, log-rotate)"]
```

---

## Key Capabilities
* **TOTP Two-Factor Authentication:** Ephemeral `crypto.randomBytes(32)` session tokens backed by host-configured `LYRA_MFA_SECRET` and sliding-window rate limiting on `/api/auth/verify`.
* **Live Host Telemetry:** Real-time CPU per-core load, memory utilization, thermal probes, filesystem usage, network interface throughput, and Docker container health via `systeminformation`.
* **Allowlisted Maintenance Automation:** Executes strictly allowlisted operations scripts via `execFile` (no shell interpolation) and validates script filenames against strict path-traversal and character rules.
* **SQLite Persistence:** Lightweight local storage for alert thresholds and cron task configurations.

---

## Security Model & Deployment Boundary
> [!WARNING]
> System monitors that expose host metrics, power actions, or maintenance scripts are designed strictly for **private LANs or authenticated mesh VPNs (e.g., WireGuard / Tailscale)**. Never expose this service directly to the public internet without a TLS reverse proxy and network-level access controls.

* Configure `LYRA_MFA_SECRET` via `.env` or container environment variables (never hardcode secrets).
* Copy `.env.example` to `.env` before starting.

---

## Quick Start

### Local Development
```bash
cp .env.example .env
# Edit .env and set a strong Base32 LYRA_MFA_SECRET
npm install
npm run lint
npm test
npm run dev
```

### Production Build & Docker
```bash
npm run build
npm start
# Or via Docker Compose:
docker compose up --build -d
```

---

## License
MIT — see [LICENSE](LICENSE).
