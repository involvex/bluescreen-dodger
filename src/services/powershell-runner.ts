// services/powershell-runner.ts
// Wraps PowerShell script execution via Bun.spawn

import { spawn } from "bun";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const SCRIPTS_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../scripts",
);

const PS_CMD = "powershell.exe";

/**
 * Runs a PowerShell script once and returns the full output as a string.
 */
export async function runPowerShellOnce(
  script: string,
  timeoutMs = 30000,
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
  const timer = setTimeout(() => {
    killed = true;
    proc.kill();
  }, timeoutMs);

  try {
    const [exitCode, output] = await Promise.all([
      proc.exited,
      new Response(proc.stdout).text(),
    ]);

    clearTimeout(timer);

    if (killed) {
      throw new Error(`PowerShell script timed out after ${timeoutMs}ms`);
    }

    if (exitCode === 143) {
      throw new Error(
        `PowerShell script timed out after ${timeoutMs}ms (SIGTERM)`,
      );
    }

    if (exitCode !== 0) {
      const err = await new Response(proc.stderr).text();
      throw new Error(`PowerShell script failed (${exitCode}): ${err}`);
    }

    return output.trim();
  } catch (e) {
    clearTimeout(timer);
    throw e;
  }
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
