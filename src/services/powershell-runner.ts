// services/powershell-runner.ts
// Wraps PowerShell script execution via Bun.spawn

import { spawn, spawnSync } from "bun";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const SCRIPTS_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../scripts",
);

const PS_CMD = "powershell.exe";

/**
 * Runs a PowerShell script once and returns the full output as a string.
 * Uses Bun.spawnSync for reliable synchronous execution on Windows.
 */
export async function runPowerShellOnce(
  script: string,
  timeoutMs = 30000,
): Promise<string> {
  const fullPath = resolve(SCRIPTS_DIR, script);

  const proc = spawnSync({
    cmd: [
      PS_CMD,
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      fullPath,
    ],
  });

  const output = proc.stdout.toString().trim();

  if (proc.exitCode !== 0) {
    const err = proc.stderr.toString().trim();
    throw new Error(
      `PowerShell script failed with exit code ${proc.exitCode}: ${err}`,
    );
  }

  return output;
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
