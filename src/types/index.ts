// types/index.ts
// TypeScript interfaces for bluescreen-dodger

export type ViewId =
  "menu" | "dashboard" | "task-manager" | "disk-io" | "speed-test" | "system-info";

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
  totalMemory: number;
  user: string;
}

export interface DiskMetrics {
  drive: string;
  label: string;
  capacity: string;
  reads: number;
  writes: number;
  time: number;
  latency: number;
}

export interface RamMetrics {
  used: number;
  total: number;
  pct: number;
  swapUsed: number;
  swapTotal: number;
  swapPct: number;
}

export interface NetworkMetrics {
  inBytesPerSecond: number;
  outBytesPerSecond: number;
}

export interface LiveMetrics {
  timestamp: string;
  cpu: number;
  perCore: number[];
  ram: RamMetrics;
  disks: DiskMetrics[];
  network: NetworkMetrics;
}

export interface ProcessRow {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
  user: string;
  ports: string;
}

export type ProcessSortField = "pid" | "cpu" | "mem" | "name";

export interface SpeedTestState {
  phase: "idle" | "ping" | "download" | "upload" | "done" | "error";
  ping: string | number;
  download: string | number;
  upload: string | number;
  error?: string;
}

export interface DashboardPanelVisibility {
  cpu: boolean;
  mem: boolean;
  net: boolean;
  disk: boolean;
  procs: boolean;
}

export const DEFAULT_DASHBOARD_PANELS: DashboardPanelVisibility = {
  cpu: true,
  mem: true,
  net: true,
  disk: true,
  procs: true,
};
