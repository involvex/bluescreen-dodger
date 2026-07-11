// services/powershell-runner.ts
// Wraps PowerShell script execution via Bun.spawn

import { spawn } from "bun";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const SCRIPTS_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../scripts",
);

const PS_CMD = "pwsh";

/**
 * Reads a ReadableStream to a string.
 */
async function streamToString(
  stream: ReadableStream<Uint8Array>,
): Promise<string> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  reader.releaseLock();
  return new TextDecoder().decode(Buffer.concat(chunks));
}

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

  const timer = setTimeout(() => {
    proc.kill();
  }, timeoutMs);

  try {
    const outputPromise = streamToString(proc.stdout!);
    const stderrPromise = streamToString(proc.stderr!);
    const exitPromise = proc.exited;

    const [output, stderr, exitCode] = await Promise.all([
      outputPromise,
      stderrPromise,
      exitPromise,
    ]);

    if (exitCode === 143) {
      throw new Error(`PowerShell script timed out after ${timeoutMs}ms`);
    }

    if (exitCode !== 0) {
      throw new Error(
        `PowerShell script failed with exit code ${exitCode}: ${stderr}`,
      );
    }

    return output.trim();
  } finally {
    clearTimeout(timer);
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
