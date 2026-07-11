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
 * Uses temp file to avoid pipe deadlocks on Windows.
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

  // Launch pwsh directly with -File (no -Command, no redirection)
  // Script writes directly to the temp file
  const proc = spawn({
    cmd: [
      PS_CMD,
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      fullPath,
      outFile,
    ],
    stdout: "pipe",
    stderr: "pipe",
  });

  const [exitCode, stdout] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
  ]);

  if (exitCode === 143) {
    throw new Error(`PowerShell script timed out after ${timeoutMs}ms`);
  }

  if (exitCode !== 0) {
    const err = await new Response(proc.stderr).text();
    throw new Error(`PowerShell script failed (${exitCode}): ${err}`);
  }

  // Script outputs the path to the temp file as its only stdout line
  const tempPath = stdout.trim();

  if (!existsSync(tempPath)) {
    throw new Error(`Script did not create output file: ${tempPath}`);
  }

  const output = readFileSync(tempPath, "utf-8");
  cleanup(tempPath);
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
