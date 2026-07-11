// services/powershell-runner.ts
// Wraps PowerShell script execution via Bun.spawn

import { spawn } from "bun";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { writeFileSync, readFileSync } from "fs";

const SCRIPTS_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../scripts",
);
const TEMP_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../.temp",
);

const PS_CMD = "pwsh";

/**
 * Runs a PowerShell script once and returns the full output as a string.
 * Uses temp file to avoid stdout pipe issues with Bun.spawn.
 */
export async function runPowerShellOnce(
  script: string,
  timeoutMs = 15000,
): Promise<string> {
  const fullPath = resolve(SCRIPTS_DIR, script);
  const tempFile = resolve(TEMP_DIR, `ps_output_${Date.now()}.json`);

  const proc = spawn({
    cmd: [
      PS_CMD,
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      fullPath,
    ],
    stdout: "pipe",
    stderr: "pipe",
  });

  let killed = false;
  const timeout = setTimeout(() => {
    killed = true;
    proc.kill();
  }, timeoutMs);

  try {
    const output = await new Response(proc.stdout).text();
    const exitCode = await proc.exited;

    if (exitCode !== 0) {
      const error = await new Response(proc.stderr).text();
      throw new Error(
        `PowerShell script failed with exit code ${exitCode}: ${error}`,
      );
    }

    return output.trim();
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Spawns a PowerShell script and returns its stdout as an async iterator.
 * Use this for continuous output streams (like get-metrics.ps1).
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

/**
 * Runs a PowerShell command inline and returns output.
 */
export async function runPowerShellCommand(command: string): Promise<string> {
  const proc = spawn({
    cmd: [
      PS_CMD,
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      command,
    ],
    stdout: "pipe",
    stderr: "pipe",
  });

  const output = await new Response(proc.stdout).text();
  await proc.exited;
  return output.trim();
}
