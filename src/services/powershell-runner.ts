// services/powershell-runner.ts
// Wraps PowerShell script execution via Bun.spawn

import { spawn } from "bun";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { unlinkSync, readFileSync, existsSync, mkdirSync } from "fs";

const SCRIPTS_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../scripts",
);
const TEMP_DIR = resolve(SCRIPTS_DIR, "../.tmp");

const PS_CMD = "pwsh";

function cleanup(...files: string[]) {
  for (const f of files) {
    try {
      unlinkSync(f);
    } catch {}
  }
}

/**
 * Runs a PowerShell script once and returns the full output as a string.
 * Uses a temp file to avoid pipe deadlocks on Windows.
 */
export async function runPowerShellOnce(
  script: string,
  timeoutMs = 30000,
): Promise<string> {
  const fullPath = resolve(SCRIPTS_DIR, script);

  if (!existsSync(TEMP_DIR)) {
    mkdirSync(TEMP_DIR, { recursive: true });
  }

  const stamp = Date.now();
  const outFile = resolve(TEMP_DIR, `out_${stamp}.txt`);
  const errFile = resolve(TEMP_DIR, `err_${stamp}.txt`);

  // Use Out-File to capture both stdout and stderr to files
  const psCommand = `& '${fullPath}' 1> '${outFile}' 2> '${errFile}'`;

  const proc = spawn({
    cmd: [
      PS_CMD,
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      psCommand,
    ],
    stdout: "ignore",
    stderr: "ignore",
  });

  const exitCode = await proc.exited;

  if (exitCode !== 0) {
    const error = existsSync(errFile) ? readFileSync(errFile, "utf-8") : "";
    const combined = existsSync(outFile) ? readFileSync(outFile, "utf-8") : "";
    cleanup(outFile, errFile);
    throw new Error(`PowerShell failed (${exitCode}): ${error || combined}`);
  }

  const output = existsSync(outFile) ? readFileSync(outFile, "utf-8") : "";
  cleanup(outFile, errFile);
  return output.trim();
}

/**
 * Spawns a PowerShell script and returns its stdout as an async iterator.
 */
export async function* spawnPowerShellStream(
  script: string,
  args: string[] = [],
): AsyncGenerator<string, void, unknown> {
  const fullPath = resolve(SCRIPTS_DIR, script);

  const proc = spawn({
    cmd: [
      PS_CMD,
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      fullPath,
      ...args,
    ],
    stdout: "pipe",
    stderr: "pipe",
  });

  const reader = proc.stdout!.getReader();
  const decoder = new TextDecoder();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      yield decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
    proc.kill();
  }
}
