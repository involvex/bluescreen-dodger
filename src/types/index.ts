// types/index.ts
// TypeScript interfaces for bluescreen-dodger

export interface SystemInfo {
  hostname: string;
  os: string;
  kernel: string;
  uptime: string;
  cpu: string;
  cpuCores: number;
  cpuThreads: number;
  gpu: string;
  motherboard: string;
  shell: string;
  totalMemory: number; // GB
}

export interface DiskMetrics {
  reads: number; // bytes/sec
  writes: number; // bytes/sec
  time: number; // % Active Time
  latency: number; // ms
}

export interface LiveMetrics {
  timestamp: string;
  cpu: number; // % CPU usage
  ram: {
    used: number; // GB used
    total: number; // GB total
    pct: number; // % used
  };
  disks: Record<string, DiskMetrics>;
}

export interface DiskRow {
  drive: string;
  readBps: number;
  writeBps: number;
  activeTime: number;
  latencyMs: number;
}

export interface ChartDataPoint {
  value: number;
  time: number;
}
