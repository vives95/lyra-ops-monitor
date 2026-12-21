import fs from "fs";
import fsPromises from "fs/promises";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);
const VALID_SCRIPT_NAME = /^[a-zA-Z0-9_-]+(?:\.sh)?$/;

export function resolveScriptsDir(): string {
  return path.resolve(process.env.LYRA_SCRIPTS_DIR || path.join(process.cwd(), "scripts"));
}

export function resolveSafeScriptPath(filename: string): string {
  const trimmed = filename.trim();
  if (!VALID_SCRIPT_NAME.test(trimmed)) {
    throw new Error("Invalid filename: use alphanumeric characters, dashes, or underscores only.");
  }
  const safeFilename = trimmed.endsWith(".sh") ? trimmed : `${trimmed}.sh`;
  const scriptsDir = resolveScriptsDir();
  const filePath = path.resolve(scriptsDir, safeFilename);
  if (path.dirname(filePath) !== scriptsDir) {
    throw new Error("Invalid filename path");
  }
  return filePath;
}

export async function ensureScriptsDir(): Promise<string> {
  const scriptsDir = resolveScriptsDir();
  if (!fs.existsSync(scriptsDir)) {
    await fsPromises.mkdir(scriptsDir, { recursive: true });
  }
  return scriptsDir;
}

export async function listScripts(): Promise<string[]> {
  const scriptsDir = await ensureScriptsDir();
  try {
    const files = await fsPromises.readdir(scriptsDir);
    return files.filter((f) => f.endsWith(".sh")).sort();
  } catch {
    return [];
  }
}

export async function saveScript(filename: string, content: string): Promise<void> {
  await ensureScriptsDir();
  const filePath = resolveSafeScriptPath(filename);
  await fsPromises.writeFile(filePath, content, { mode: 0o755 });
}

export async function deleteScript(filename: string): Promise<void> {
  const filePath = resolveSafeScriptPath(filename);
  if (fs.existsSync(filePath)) {
    await fsPromises.unlink(filePath);
  }
}

export async function executeScript(filename: string): Promise<string> {
  const filePath = resolveSafeScriptPath(filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Script not found: ${filename}`);
  }

  await fsPromises.chmod(filePath, 0o755);

  try {
    const { stdout, stderr } = await execFileAsync("/bin/bash", [filePath], { timeout: 30000 });
    return stdout + (stderr ? `\n[STDERR]:\n${stderr}` : "");
  } catch (error: any) {
    return (error.stdout || "") + "\n[ERROR]:\n" + (error.stderr || error.message);
  }
}
