// services/sysmon-service.ts
// Native Windows metrics via @bun-win32/sysmon

import {
  CpuSampler,
  NetSampler,
  ProcessSampler,
  computerName,
  cpuLayout,
  diskIoCounters,
  drives,
  memory,
  osInfo,
  performanceInfo,
  sampleCounters,
  smbios,
  uptimeMs,
  userName,
} from "@bun-win32/sysmon";
import type { DiskMetrics, LiveMetrics, SystemInfo } from "../types/index.ts";
import { formatUptime, humanFileSize } from "../ui/utils.ts";

function extractDriveLetter(instance: string): string | null {
  const match = /([A-Za-z]:)/.exec(instance);
  return match ? match[1]!.toUpperCase() : null;
}

/**
 * Fetches static system information (winfetch-style).
 */
export async function getSystemInfo(): Promise<SystemInfo> {
  const [os, layout, smb, ram] = await Promise.all([
    Promise.resolve(osInfo()),
    Promise.resolve(cpuLayout()),
    Promise.resolve(smbios()),
    Promise.resolve(memory()),
  ]);

  const totalMemoryGB =
    Math.round((Number(ram.totalPhysicalBytes) / 1024 ** 3) * 100) / 100;

  const cpuName =
    smb.processors?.[0]?.version?.trim() ||
    `Processor (${layout.logicalProcessorCount} logical)`;

  const gpuName = "Windows Display"; // SMBIOS doesn't expose GPU; keep simple

  const board = smb.baseboard
    ? `${smb.baseboard.manufacturer} ${smb.baseboard.product}`.trim()
    : "Unknown";

  return {
    hostname: computerName(),
    os: `Windows ${os.major}.${os.minor} build ${os.build}`,
    kernel: `${os.major}.${os.minor}.${os.build}`,
    uptime: formatUptime(uptimeMs()),
    cpu: cpuName,
    cpuCores: layout.logicalProcessorCount,
    cpuThreads: layout.logicalProcessorCount,
    gpu: gpuName,
    motherboard: board,
    shell: process.env.ComSpec ?? "cmd.exe",
    totalMemory: totalMemoryGB,
    user: userName(),
  };
}

export interface MetricsSampler {
  sample(): LiveMetrics;
  sampleProcesses(limit: number): ReturnType<ProcessSampler["sample"]>;
  dispose(): void;
}

/**
 * Creates a sampler holding CPU/Net/Process state for live updates.
 */
export function createMetricsSampler(): MetricsSampler {
  const cpuSampler = new CpuSampler();
  const netSampler = new NetSampler();
  const processSampler = new ProcessSampler();

  // Prime samplers
  cpuSampler.sample();
  netSampler.sample();
  processSampler.sample(1);

  let lastDiskMetrics: DiskMetrics[] = [];
  let lastDiskFetch = 0;
  const DISK_INTERVAL_MS = 2000;

  function fetchDiskMetrics(): DiskMetrics[] {
    const now = Date.now();
    if (now - lastDiskFetch < DISK_INTERVAL_MS && lastDiskMetrics.length > 0) {
      return lastDiskMetrics;
    }
    lastDiskFetch = now;

    const driveList = drives();
    const physicalIo = diskIoCounters(200);

    let logicalCounters: Record<string, number> = {};
    try {
      logicalCounters = sampleCounters(
        ["\\LogicalDisk(*)\\% Disk Time", "\\LogicalDisk(*)\\Avg. Disk sec/Transfer"],
        200,
      );
    } catch {
      /* PDH may fail without admin */
    }

    const ioByDrive = new Map<string, { reads: number; writes: number }>();
    for (const io of physicalIo) {
      const letter = extractDriveLetter(io.instance);
      if (letter) {
        ioByDrive.set(letter, {
          reads: io.readBytesPerSecond,
          writes: io.writeBytesPerSecond,
        });
      }
    }

    lastDiskMetrics = driveList
      .filter((d) => d.driveTypeName === "fixed" || d.driveTypeName === "removable")
      .map((d) => {
        const letter = d.path.replace(/\\$/, "").toUpperCase();
        const io = ioByDrive.get(letter) ?? { reads: 0, writes: 0 };
        const activeKey = `\\LogicalDisk(${letter.replace(":", "_")})\\% Disk Time`;
        const latencyKey = `\\LogicalDisk(${letter.replace(":", "_")})\\Avg. Disk sec/Transfer`;
        const altActiveKey = `\\LogicalDisk(${letter})\\% Disk Time`;
        const altLatencyKey = `\\LogicalDisk(${letter})\\Avg. Disk sec/Transfer`;

        const activeTime =
          logicalCounters[activeKey] ?? logicalCounters[altActiveKey] ?? 0;
        const latency =
          logicalCounters[latencyKey] ?? logicalCounters[altLatencyKey] ?? 0;

        const used = d.totalBytes - d.freeBytes;
        const capacity = humanFileSize(used) + " / " + humanFileSize(d.totalBytes);

        return {
          drive: letter,
          label: d.label || d.filesystem || "-",
          capacity,
          reads: io.reads,
          writes: io.writes,
          time: activeTime,
          latency,
        };
      });

    return lastDiskMetrics;
  }

  return {
    sample(): LiveMetrics {
      const cpuSample = cpuSampler.sample();
      const netRates = netSampler.sample();
      const ram = memory();
      const perf = performanceInfo();

      const memTotalGB = Number(ram.totalPhysicalBytes) / 1024 ** 3;
      const memUsedGB =
        (Number(ram.totalPhysicalBytes) - Number(ram.availablePhysicalBytes)) /
        1024 ** 3;
      const memPct = (memUsedGB / memTotalGB) * 100;

      const swapTotal = Number(perf.commitLimitBytes);
      const swapUsed = Number(perf.commitTotalBytes);
      const swapPct = swapTotal > 0 ? (swapUsed / swapTotal) * 100 : 0;

      const totalIn = netRates.reduce((s, r) => s + r.inBytesPerSecond, 0);
      const totalOut = netRates.reduce((s, r) => s + r.outBytesPerSecond, 0);

      return {
        timestamp: new Date().toISOString(),
        cpu: Math.round(cpuSample.total * 1000) / 10,
        perCore: cpuSample.perCore.map((c) => Math.round(c * 1000) / 10),
        ram: {
          used: Math.round(memUsedGB * 100) / 100,
          total: Math.round(memTotalGB * 100) / 100,
          pct: Math.round(memPct * 10) / 10,
          swapUsed: swapUsed / 1024 ** 3,
          swapTotal: swapTotal / 1024 ** 3,
          swapPct: Math.round(swapPct * 10) / 10,
        },
        disks: fetchDiskMetrics(),
        network: {
          inBytesPerSecond: totalIn,
          outBytesPerSecond: totalOut,
        },
      };
    },

    sampleProcesses(limit: number) {
      return processSampler.sample(limit);
    },

    dispose() {
      /* samplers have no explicit dispose */
    },
  };
}

/**
 * Async generator polling live metrics every second.
 */
export async function* watchLiveMetrics(
  sampler: MetricsSampler,
): AsyncGenerator<LiveMetrics, void, unknown> {
  while (true) {
    yield sampler.sample();
    await new Promise((r) => setTimeout(r, 1000));
  }
}
