import express from "express";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import speakeasy from "speakeasy";
import si from "systeminformation";
import fs from "fs";
import fsPromises from "fs/promises";
import path from "path";
import db from "./database.js";
import {
  listScripts,
  saveScript,
  deleteScript,
  executeScript,
  resolveScriptsDir,
} from "./scriptsService.js";

const execFileAsync = promisify(execFile);
const router = express.Router();

const SESSION_TTL = 12 * 60 * 60 * 1000;
const sessions = new Map<string, number>();

const AUTH_WINDOW_MS = 5 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 5;
const authAttempts = new Map<string, { count: number; resetAt: number }>();

export const MAINTAIN_ALLOWLIST: Record<string, string> = {
  "cache-purge": "cache-purge.sh",
  "db-vacuum": "db-vacuum.sh",
  "log-rotate": "log-rotate.sh",
  "monitor": "monitor.sh",
  "security-scan": "security-scan.sh",
};

function getMfaSecret(): string {
  const secret = process.env.LYRA_MFA_SECRET?.trim();
  if (!secret) {
    throw new Error("LYRA_MFA_SECRET environment variable is required.");
  }
  return secret;
}

export const authMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const token = req.headers["authorization"];
  if (typeof token !== "string") {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const expiry = sessions.get(token);
  if (expiry && expiry > Date.now()) {
    sessions.set(token, Date.now() + SESSION_TTL);
    return next();
  }
  sessions.delete(token);
  return res.status(401).json({ error: "Unauthorized" });
};

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const record = authAttempts.get(clientKey);
  if (!record || record.resetAt <= now) {
    authAttempts.set(clientKey, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    return false;
  }
  record.count += 1;
  return record.count > AUTH_MAX_ATTEMPTS;
}

async function getIspUsageFromState(): Promise<number | null> {
  try {
    const filePath = process.env.LYRA_ISP_STATE_PATH || path.join(process.cwd(), "data", "isp_usage_state");
    const content = await fsPromises.readFile(filePath, "utf-8");
    let savedTotal = 0;

    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (trimmed.startsWith("saved_total=")) {
        const parsed = parseInt(trimmed.split("=")[1], 10);
        if (!Number.isNaN(parsed)) savedTotal = parsed;
      }
    }

    return Number((savedTotal / (1024 * 1024 * 1024)).toFixed(2));
  } catch {
    return null;
  }
}

const LOGS_DIR = path.join(process.cwd(), "logs");
const HEALTH_LOG = path.join(LOGS_DIR, "hardware_health.log");

if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true });

if (process.env.NODE_ENV !== "test") {
  setInterval(async () => {
    try {
      const [cpu, mem] = await Promise.all([si.currentLoad(), si.mem()]);
      const entry = `[${new Date().toISOString()}] CPU: ${Math.round(cpu.currentLoad)}% | RAM: ${(mem.active / (1024 ** 3)).toFixed(2)}GB used\n`;
      fs.appendFileSync(HEALTH_LOG, entry);
    } catch (err) {
      console.error("Auto-log failed:", err);
    }
  }, 60000);
}

router.get("/config/schedule", authMiddleware, (_req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM scheduler").all();
    res.json(rows);
  } catch {
    res.status(500).json({ error: "Failed to fetch schedules" });
  }
});

router.post("/config/schedule", authMiddleware, (req, res) => {
  const { task, schedule } = req.body ?? {};
  if (typeof task !== "string" || typeof schedule !== "string" || !task.trim() || !schedule.trim()) {
    return res.status(400).json({ error: "Valid task and schedule are required" });
  }
  try {
    const stmt = db.prepare("INSERT INTO scheduler (task, schedule) VALUES (?, ?)");
    const info = stmt.run(task.trim(), schedule.trim());
    res.json({ id: info.lastInsertRowid, task: task.trim(), schedule: schedule.trim(), status: "Active" });
  } catch {
    res.status(500).json({ error: "Failed to save schedule" });
  }
});

router.get("/config/alerts", authMiddleware, (_req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM alerts").all();
    res.json(rows);
  } catch {
    res.status(500).json({ error: "Failed to fetch alerts" });
  }
});

router.post("/config/alerts", authMiddleware, (req, res) => {
  const { metric, threshold, condition } = req.body ?? {};
  if (typeof metric !== "string" || typeof threshold !== "number" || typeof condition !== "string") {
    return res.status(400).json({ error: "Valid metric, numeric threshold, and condition are required" });
  }
  try {
    const stmt = db.prepare("INSERT INTO alerts (metric, threshold, condition) VALUES (?, ?, ?)");
    const info = stmt.run(metric.trim(), threshold, condition.trim());
    res.json({ id: info.lastInsertRowid, metric: metric.trim(), threshold, condition: condition.trim(), active: 1 });
  } catch {
    res.status(500).json({ error: "Failed to save alert" });
  }
});

router.post("/auth/verify", (req, res) => {
  const clientKey = req.ip || "unknown";
  if (isRateLimited(clientKey)) {
    return res.status(429).json({ error: "Too many verification attempts. Try again later." });
  }

  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: "A 6-digit authenticator code is required" });
  }

  try {
    const isValid = speakeasy.totp.verify({
      secret: getMfaSecret(),
      encoding: "base32",
      token: code,
    });

    if (!isValid) {
      return res.status(401).json({ error: "Invalid authenticator code" });
    }

    authAttempts.delete(clientKey);
    const sessionToken = crypto.randomBytes(32).toString("hex");
    sessions.set(sessionToken, Date.now() + SESSION_TTL);
    return res.json({ success: true, token: sessionToken });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Security validation failed" });
  }
});

router.get("/status", authMiddleware, async (_req, res) => {
  try {
    const [cpu, mem, temp, filesystems, netStats, docker, ispUsage] = await Promise.all([
      si.currentLoad(),
      si.mem(),
      si.cpuTemperature(),
      si.fsSize(),
      si.networkStats(),
      si.dockerContainers(),
      getIspUsageFromState(),
    ]);

    const cpuCurrentLoad = cpu.cpus.map((c) => Math.round(c.load));
    const avgCpuLoad = Math.round(cpu.currentLoad);
    const ram = {
      used: Number((mem.active / (1024 * 1024 * 1024)).toFixed(1)),
      total: Number((mem.total / (1024 * 1024 * 1024)).toFixed(1)),
      unit: "GB",
    };

    const currentTemp = temp.main || (temp.cores.length > 0 ? Math.max(...temp.cores) : 0);

    const storage = filesystems
      .map((f) => ({
        mount: f.mount,
        usage: Math.round(f.use),
        free: (f.available / (1024 * 1024 * 1024)).toFixed(0) + "GB",
        total: (f.size / (1024 * 1024 * 1024)).toFixed(0) + "GB",
      }))
      .filter((f) => f.mount === "/" || f.mount.includes("/app") || f.mount.includes("/data"))
      .slice(0, 2);

    const primaryNet =
      netStats.find((n) => n.operstate === "up") ||
      netStats[0] || { rx_bytes: 0, tx_bytes: 0 };

    const bandwidth = {
      isp:
        ispUsage !== null
          ? `${ispUsage} GB`
          : `${(primaryNet.rx_bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`,
      local: `${(primaryNet.tx_bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`,
      total: `${((primaryNet.rx_bytes + primaryNet.tx_bytes) / (1024 * 1024 * 1024)).toFixed(1)} GB`,
    };

    const estWatts = 10 + Math.round((avgCpuLoad / 100) * 50);

    res.json({
      cpu: cpuCurrentLoad,
      ram,
      temp: currentTemp,
      storage,
      bandwidth,
      power: { watts: estWatts, status: "Normal", dailyUnits: ((estWatts * 24) / 1000).toFixed(2) },
      docker: {
        running: docker.filter((c) => c.state === "running").length,
        unhealthy: docker.filter((c) => c.state !== "running" && c.state !== "exited").length,
      },
    });
  } catch (err) {
    console.error("Hardware fetch error:", err);
    res.status(500).json({ error: "Failed to read hardware sensors" });
  }
});

router.post("/power", authMiddleware, async (req, res) => {
  const { action } = req.body ?? {};
  if (action !== "reboot" && action !== "shutdown") {
    return res.status(400).json({ error: "Invalid power action" });
  }

  const isWindows = process.platform === "win32";
  try {
    if (isWindows) {
      await execFileAsync("shutdown", [action === "reboot" ? "/r" : "/s", "/t", "0"]);
    } else {
      const args = action === "reboot" ? ["reboot"] : ["shutdown", "-h", "now"];
      await execFileAsync("sudo", args);
    }
    res.json({ message: `${action} signal dispatched.` });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to execute power action" });
  }
});

router.post("/maintain", authMiddleware, async (req, res) => {
  const scriptKey = typeof req.body?.script === "string" ? req.body.script.trim() : "";
  const allowedScript = MAINTAIN_ALLOWLIST[scriptKey];
  if (!allowedScript) {
    return res.status(400).json({
      error: "Script is not in the maintenance allowlist",
      allowed: Object.keys(MAINTAIN_ALLOWLIST),
    });
  }

  const scriptPath = path.join(resolveScriptsDir(), allowedScript);
  if (!fs.existsSync(scriptPath)) {
    return res.status(404).json({ error: `Allowlisted script missing: ${allowedScript}` });
  }

  try {
    const { stdout, stderr } = await execFileAsync("/bin/bash", [scriptPath], { timeout: 30000 });
    return res.json({
      message: `Executed ${scriptKey} successfully.`,
      output: stdout,
      error: stderr,
    });
  } catch (err: any) {
    return res.status(500).json({
      message: `Failed to execute ${scriptKey}`,
      error: err?.message || "Execution failed",
    });
  }
});

router.get("/scripts", authMiddleware, async (_req, res) => {
  try {
    const scripts = await listScripts();
    res.json(scripts);
  } catch {
    res.status(500).json({ error: "Failed to list scripts" });
  }
});

router.post("/scripts", authMiddleware, async (req, res) => {
  const { filename, content } = req.body ?? {};
  if (typeof filename !== "string" || typeof content !== "string" || !filename.trim() || !content) {
    return res.status(400).json({ error: "Missing filename or content" });
  }
  try {
    await saveScript(filename, content);
    res.json({ success: true, message: "Script saved successfully" });
  } catch (err: any) {
    const status = err?.message?.includes("Invalid") ? 400 : 500;
    res.status(status).json({ error: err?.message || "Failed to save script" });
  }
});

router.delete("/scripts/:filename", authMiddleware, async (req, res) => {
  try {
    await deleteScript(req.params.filename);
    res.json({ success: true });
  } catch (err: any) {
    const status = err?.message?.includes("Invalid") ? 400 : 500;
    res.status(status).json({ error: err?.message || "Failed to delete script" });
  }
});

router.post("/scripts/:filename/execute", authMiddleware, async (req, res) => {
  try {
    const output = await executeScript(req.params.filename);
    res.json({ success: true, output });
  } catch (err: any) {
    const status = err?.message?.includes("Invalid") ? 400 : err?.message?.includes("not found") ? 404 : 500;
    res.status(status).json({ error: err?.message || "Execution failed" });
  }
});

export function _resetAuthStateForTests() {
  sessions.clear();
  authAttempts.clear();
}

export default router;
