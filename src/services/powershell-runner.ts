// services/powershell-runner.ts
// Wraps PowerShell script execution via Bun.spawn

import { spawn } from "bun";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const SCRIPTS_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../scripts",
);

export interface PowerShellOptions {
  script: string;
  args?: string[];
}

function getPowerShellCmd(): string {
  try {
    const result = spawn({
      cmd: ["pwsh", "-Version"],
      stdout: "pipe",
    });
    return "pwsh";
  } catch {
    return "powershell.exe";
  }
}

const PS_CMD = "pwsh";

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
 * Runs a PowerShell script once and returns the full output as a string.
 * Use for one-shot scripts like get-system-info.ps1.
 */
export async function runPowerShellOnce(
  script: string,
  timeoutMs = 15000,
): Promise<string> {
  const fullPath = resolve(SCRIPTS_DIR, script);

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

    if (exitCode !== 0 && !killed) {
      const error = await new Response(proc.stderr).text();
      throw new Error(
        `PowerShell script failed with exit code ${exitCode}: ${error}`,
      );
    }

    if (killed) {
      throw new Error(`PowerShell script timed out after ${timeoutMs}ms`);
    }

    return output.trim();
  } finally {
    clearTimeout(timeout);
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
