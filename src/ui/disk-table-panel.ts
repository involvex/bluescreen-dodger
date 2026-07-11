// ui/disk-table-panel.ts
// Bottom panel - detailed disk metrics table (Task Manager style)

import contrib from "blessed-contrib";
import blessed from "blessed";
import type { LiveMetrics } from "../types/index";

function formatBytesPerSec(bytesPerSec: number): string {
  if (bytesPerSec === 0) return "0 B/s";
  const units = ["B/s", "KB/s", "MB/s", "GB/s"];
  let unitIndex = 0;
  let value = bytesPerSec;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

function formatMs(ms: number): string {
  if (ms === 0) return "0 ms";
  if (ms < 1) return `${(ms * 1000).toFixed(0)} µs`;
  return `${ms.toFixed(1)} ms`;
}

export interface DiskTablePanelOptions {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
}

/**
 * Creates the disk metrics table panel using blessed-contrib table.
 */
export function createDiskTablePanel(
  screen: blessed.Widgets.Screen,
  options: DiskTablePanelOptions,
): {
  table: contrib.Widgets.TableElement;
  container: blessed.Widgets.BoxElement;
} {
  const container = blessed.box({
    parent: screen,
    row: options.row,
    col: options.col,
    rowSpan: options.rowSpan,
    colSpan: options.colSpan,
    border: { type: "line", fg: "cyan" },
    style: {
      fg: "green",
      bg: "black",
      border: { fg: "cyan" },
    },
    label: " {bold}{cyan-fg}■ DISK I/O{/cyan-fg}  ",
  } as any);

  const table = contrib.table({
    parent: container,
    top: 1,
    left: 1,
    right: 1,
    bottom: 0,
    keys: false,
    fg: "green",
    style: {
      header: { fg: "cyan", bold: true },
      cell: { fg: "green" },
      border: { fg: "cyan" },
    },
    columnSpacing: 2,
    columnWidth: [8, 14, 14, 12, 14],
  } as any);

  return { table, container };
}

/**
 * Updates the disk table with new metrics data.
 */
export function updateDiskTable(
  table: contrib.Widgets.TableElement,
  metrics: LiveMetrics,
): void {
  const diskRows: string[][] = [];

  diskRows.push([
    "{cyan-fg}DRIVE{/cyan-fg}",
    "{cyan-fg}READ{/cyan-fg}",
    "{cyan-fg}WRITE{/cyan-fg}",
    "{cyan-fg}ACTIVE%{/cyan-fg}",
    "{cyan-fg}LATENCY{/cyan-fg}",
  ]);

  const drives = Object.keys(metrics.disks).sort();

  for (const drive of drives) {
    const disk = metrics.disks[drive];
    if (!disk) continue;

    let activeColor = "green";
    if (disk.time > 80) activeColor = "yellow";
    if (disk.time > 95) activeColor = "red";

    diskRows.push([
      "{green-fg}" + drive + "{/green-fg}",
      "{green-fg}" + formatBytesPerSec(disk.reads) + "{/green-fg}",
      "{green-fg}" + formatBytesPerSec(disk.writes) + "{/green-fg}",
      "{" +
        activeColor +
        "-fg}" +
        disk.time.toFixed(1) +
        "%{/" +
        activeColor +
        "-fg}",
      "{green-fg}" + formatMs(disk.latency) + "{/green-fg}",
    ]);
  }

  table.setData({
    headers: diskRows[0],
    data: diskRows.slice(1),
  });
}
