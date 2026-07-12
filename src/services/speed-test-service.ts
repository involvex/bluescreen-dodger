// services/speed-test-service.ts
// OOKLA speedtest CLI wrapper — no speedtest-net/lzma-native (Bun-incompatible)

import { createHash } from "node:crypto";
import { mkdir, access } from "node:fs/promises";
import { constants } from "node:fs";
import { join } from "node:path";
import { roundTo } from "round-to";
import type { SpeedTestState } from "../types/index.ts";

export type SpeedTestProgressCallback = (state: SpeedTestState) => void;

export const SPEED_TEST_UNIT = "Mbps";

const BINARY_VERSION = "1.0.0";
const WIN_PKG_SHA = "64054a021dd7d49e618799a35ddbc618dcfc7b3990e28e513a420741717ac1ad";
const CACHE_DIR = join(import.meta.dir, "../../.cache/speedtest");

interface SpeedTestResult {
  ping: { latency: number };
  download: { bandwidth: number };
  upload: { bandwidth: number };
}

interface SpeedTestJsonEvent {
  type?: string;
  ping?: { latency: number; jitter?: number };
  download?: { bandwidth: number; progress?: number };
  upload?: { bandwidth: number; progress?: number };
  error?: string;
  message?: string;
  level?: string;
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function sha256File(path: string): Promise<string> {
  const hash = createHash("sha256");
  hash.update(Buffer.from(await Bun.file(path).arrayBuffer()));
  return hash.digest("hex");
}

/**
 * Ensures the OOKLA speedtest CLI binary is cached locally.
 */
async function ensureBinary(): Promise<string> {
  await mkdir(CACHE_DIR, { recursive: true });

  const binName = `win-x64-${BINARY_VERSION}.exe`;
  const binPath = join(CACHE_DIR, binName);
  if (await fileExists(binPath)) {
    return binPath;
  }

  const pkgName = `win64-${BINARY_VERSION}.zip`;
  const pkgPath = join(CACHE_DIR, pkgName);

  if (!(await fileExists(pkgPath))) {
    const url = `https://install.speedtest.net/app/cli/ookla-speedtest-${BINARY_VERSION}-win64.zip`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to download speedtest CLI (${response.status})`);
    }
    await Bun.write(pkgPath, response);
  }

  const fileSha = await sha256File(pkgPath);
  if (fileSha !== WIN_PKG_SHA) {
    throw new Error(`SHA mismatch for speedtest package (got ${fileSha})`);
  }

  const extractDir = join(CACHE_DIR, "extract");
  await mkdir(extractDir, { recursive: true });

  const proc = Bun.spawn(
    [
      "powershell.exe",
      "-NoProfile",
      "-Command",
      `Expand-Archive -Path '${pkgPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    const err = await new Response(proc.stderr).text();
    throw new Error(`Failed to extract speedtest CLI: ${err}`);
  }

  const extracted = join(extractDir, "speedtest.exe");
  if (!(await fileExists(extracted))) {
    throw new Error("speedtest.exe not found after extraction");
  }

  await Bun.write(binPath, Bun.file(extracted));
  return binPath;
}

function formatSpeed(bandwidth: number): number {
  return (bandwidth * 8) / 1000 / 1000;
}

function parseJsonLine(line: string): SpeedTestJsonEvent | null {
  if (!line.startsWith("{")) return null;
  try {
    return JSON.parse(line) as SpeedTestJsonEvent;
  } catch {
    return null;
  }
}

/**
 * Runs a speed test with progress callbacks.
 */
export async function runSpeedTest(
  onProgress: SpeedTestProgressCallback,
): Promise<SpeedTestState> {
  const state: SpeedTestState = {
    phase: "ping",
    ping: "",
    download: "",
    upload: "",
  };

  onProgress({ ...state });

  try {
    const binary = await ensureBinary();
    const args = ["-f", "json", "-P", "8", "-p", "--accept-license", "--accept-gdpr"];

    const proc = Bun.spawn([binary, ...args], {
      stdout: "pipe",
      stderr: "pipe",
      windowsHide: true,
    });

    const captured: { speedResult: SpeedTestResult | null } = { speedResult: null };
    let stderrBuffer = "";

    const handleLine = (line: string, isError: boolean) => {
      if (!line.trim()) return;
      const parsed = parseJsonLine(line);
      if (parsed) {
        if (parsed.error) {
          throw new Error(parsed.error);
        }
        if (parsed.type === "log" && parsed.level === "error" && parsed.message) {
          throw new Error(parsed.message);
        }

        switch (parsed.type) {
          case "ping": {
            state.phase = "ping";
            state.ping = Math.round(parsed.ping?.latency ?? 0);
            break;
          }
          case "download": {
            state.phase = "download";
            if (parsed.download?.bandwidth) {
              const speed = formatSpeed(parsed.download.bandwidth);
              state.download = roundTo(speed, speed >= 10 ? 0 : 1);
            }
            break;
          }
          case "upload": {
            state.phase = "upload";
            if (parsed.upload?.bandwidth) {
              const speed = formatSpeed(parsed.upload.bandwidth);
              state.upload = roundTo(speed, speed >= 10 ? 0 : 1);
            }
            break;
          }
          case "result": {
            if (parsed.ping && parsed.download && parsed.upload) {
              captured.speedResult = {
                ping: parsed.ping,
                download: parsed.download,
                upload: parsed.upload,
              };
            }
            break;
          }
        }
        onProgress({ ...state });
        return;
      }
      if (isError && !/\] \[(info|warning)]/.test(line)) {
        stderrBuffer += line + "\n";
      }
    };

    const pumpStream = async (
      stream: ReadableStream<Uint8Array> | null,
      isError: boolean,
    ) => {
      if (!stream) return;
      const reader = stream.getReader();
      const decoder = new TextDecoder();
      let partial = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        partial += decoder.decode(value, { stream: true });
        const lines = partial.split(/\r?\n/);
        partial = lines.pop() ?? "";
        for (const line of lines) {
          handleLine(line, isError);
        }
      }
      if (partial.trim()) {
        handleLine(partial, isError);
      }
    };

    await Promise.all([pumpStream(proc.stdout, false), pumpStream(proc.stderr, true)]);

    const exitCode = await proc.exited;
    if (exitCode !== 0 && !captured.speedResult) {
      throw new Error(stderrBuffer.trim() || `speedtest exited with code ${exitCode}`);
    }

    if (captured.speedResult) {
      const ping = Math.round(captured.speedResult.ping.latency);
      const download = roundTo(
        formatSpeed(captured.speedResult.download.bandwidth),
        formatSpeed(captured.speedResult.download.bandwidth) >= 10 ? 0 : 1,
      );
      const upload = roundTo(
        formatSpeed(captured.speedResult.upload.bandwidth),
        formatSpeed(captured.speedResult.upload.bandwidth) >= 10 ? 0 : 1,
      );

      const finalState: SpeedTestState = {
        phase: "done",
        ping,
        download,
        upload,
      };
      onProgress(finalState);
      return finalState;
    }

    const finalState: SpeedTestState = {
      phase: "done",
      ping: state.ping,
      download: state.download,
      upload: state.upload,
    };
    onProgress(finalState);
    return finalState;
  } catch (err) {
    const errorState: SpeedTestState = {
      phase: "error",
      ping: state.ping,
      download: state.download,
      upload: state.upload,
      error: err instanceof Error ? err.message : String(err),
    };
    onProgress(errorState);
    return errorState;
  }
}
