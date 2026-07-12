// ui/utils.ts
// Shared formatting helpers

const CHART_COLORS = [
  "magenta",
  "cyan",
  "green",
  "yellow",
  "blue",
  "red",
  "white",
  "magenta",
  "cyan",
];

export function chartColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length] ?? "green";
}

export function humanFileSize(bytes: number, perSec = false): string {
  if (bytes === 0) return perSec ? "0 B/s" : "0 B";
  const units = perSec
    ? ["B/s", "KB/s", "MB/s", "GB/s"]
    : ["B", "KB", "MB", "GB", "TB"];
  let unitIndex = 0;
  let value = bytes;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

export function formatUptime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function formatBytesPerSec(bytesPerSec: number): string {
  return humanFileSize(bytesPerSec, true);
}

export function formatMs(seconds: number): string {
  if (seconds === 0) return "0 ms";
  const ms = seconds * 1000;
  if (ms < 1) return `${(ms * 1000).toFixed(0)} µs`;
  return `${ms.toFixed(1)} ms`;
}

export function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 3) + "...";
}
