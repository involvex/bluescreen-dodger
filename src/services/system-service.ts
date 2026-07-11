// services/system-service.ts
// Provides system info and live metrics using systeminformation npm package
// No PowerShell scripts needed - runs directly in Bun

import * as si from "systeminformation";
import type { SystemInfo, LiveMetrics, DiskMetrics } from "../types/index";

// ─── Static Info ───────────────────────────────────────────────────────────

/**
 * Fetches static system information (winfetch-style).
 * Data doesn't change during runtime — fetched once at startup.
 */
export async function getSystemInfo(): Promise<SystemInfo> {
  const [osInfo, cpu, system, graphics, memLayout] = await Promise.all([
    si.osInfo(),
    si.cpu(),
    si.system(),
    si.graphics(),
    si.memLayout(),
  ]);

  const totalMemoryGB =
    Math.round((memLayout.reduce((s, m) => s + m.size, 0) / 1024 ** 3) * 100) /
    100;

  const gpuName = graphics.controllers[0]?.model?.trim() ?? "Unknown";

  return {
    hostname: osInfo.hostname,
    os: `${osInfo.distro} ${osInfo.arch}`,
    kernel: osInfo.kernel,
    uptime: formatUptime((await si.time()).uptime),
    cpu: cpu.brand.trim(),
    cpuCores: cpu.physicalCores,
    cpuThreads: cpu.cores,
    gpu: gpuName,
    motherboard: `${system.manufacturer} ${system.model}`.trim(),
    shell: "cmd.exe",
    totalMemory: totalMemoryGB,
  };
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

// ─── Live Metrics ────────────────────────────────────────────────────────────

/**
 * Fetches live metrics (CPU load, RAM usage, disk space).
 * Poll this every second for live updates.
 */
export async function getLiveMetrics(
  _totalMemoryGB: number,
): Promise<LiveMetrics> {
  const [currentLoad, mem, fsSizes, disksIO] = await Promise.all([
    si.currentLoad(),
    si.mem(),
    si.fsSize(),
    si.disksIO(),
  ]);

  // Build per-drive disk info from fsSize
  // Each drive shows its own space usage + the system-wide I/O rate
  const disks: Record<string, DiskMetrics> = {};
  const sysReadRate = disksIO?.rIO_sec ?? 0;
  const sysWriteRate = disksIO?.wIO_sec ?? 0;

  for (const fs of fsSizes) {
    if (!fs.mount) continue;
    // Normalize mount to drive letter
    const drive = fs.mount.match(/^([A-Za-z]):/)
      ? fs.mount.replace(/:\\$/, ":").replace(/:$/, ":")
      : fs.mount;

    disks[drive] = {
      reads: sysReadRate, // system-wide rate shown for each drive
      writes: sysWriteRate,
      time: disksIO?.rWaitPercent ?? 0,
      latency: disksIO?.tWaitTime ?? 0,
    };
  }

  const memTotalGB = mem.total / 1024 ** 3;
  const memUsedGB = mem.used / 1024 ** 3;
  const memPct = (memUsedGB / memTotalGB) * 100;

  return {
    timestamp: new Date().toISOString(),
    cpu: Math.round(currentLoad.currentLoad * 10) / 10,
    ram: {
      used: Math.round(memUsedGB * 100) / 100,
      total: Math.round(memTotalGB * 100) / 100,
      pct: Math.round(memPct * 10) / 10,
    },
    disks,
  };
}

// ─── Live Stream ─────────────────────────────────────────────────────────────

/**
 * Creates a live metrics iterator that polls every second.
 */
export async function* watchLiveMetrics(
  totalMemoryGB: number,
): AsyncGenerator<LiveMetrics, void, unknown> {
  while (true) {
    yield await getLiveMetrics(totalMemoryGB);
    await new Promise((r) => setTimeout(r, 1000));
  }
}
