// ui/disk-table-panel.ts
// Disk I/O table for disk-io view

import contrib from "blessed-contrib";
import type { DiskMetrics } from "../types/index.ts";
import { formatBytesPerSec, formatMs } from "./utils.ts";

export function createDiskTable(grid: contrib.grid): contrib.Widgets.TableElement {
  return grid.set(0, 0, 11, 12, contrib.table, {
    keys: false,
    fg: "green",
    label: " {bold}{cyan-fg}■ DISK I/O{/cyan-fg} ",
    border: { type: "line", fg: "cyan" },
    style: {
      header: { fg: "cyan", bold: true },
      cell: { fg: "green" },
      border: { fg: "cyan" },
    },
    columnSpacing: 2,
    columnWidth: [6, 12, 16, 12, 12, 10, 12],
  }) as contrib.Widgets.TableElement;
}

export function updateDiskTable(
  table: contrib.Widgets.TableElement,
  disks: DiskMetrics[],
): void {
  const headers = [
    "{cyan-fg}DRIVE{/cyan-fg}",
    "{cyan-fg}LABEL{/cyan-fg}",
    "{cyan-fg}CAPACITY{/cyan-fg}",
    "{cyan-fg}READ{/cyan-fg}",
    "{cyan-fg}WRITE{/cyan-fg}",
    "{cyan-fg}ACTIVE%{/cyan-fg}",
    "{cyan-fg}LATENCY{/cyan-fg}",
  ];

  const data = disks.map((disk) => {
    let activeColor = "green";
    if (disk.time > 80) activeColor = "yellow";
    if (disk.time > 95) activeColor = "red";

    return [
      "{green-fg}" + disk.drive + "{/green-fg}",
      "{green-fg}" + disk.label + "{/green-fg}",
      "{green-fg}" + disk.capacity + "{/green-fg}",
      "{green-fg}" + formatBytesPerSec(disk.reads) + "{/green-fg}",
      "{green-fg}" + formatBytesPerSec(disk.writes) + "{/green-fg}",
      "{" + activeColor + "-fg}" + disk.time.toFixed(1) + "%{/" + activeColor + "-fg}",
      "{green-fg}" + formatMs(disk.latency) + "{/green-fg}",
    ];
  });

  table.setData({ headers, data });
}
