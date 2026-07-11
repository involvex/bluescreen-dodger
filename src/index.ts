// index.ts
// Main entry point for bluescreen-dodger TUI
// Combines winfetch + gtop + Task Manager disk metrics

import blessed from "blessed";
import contrib from "blessed-contrib";
import {
  runPowerShellOnce,
  spawnPowerShellStream,
} from "./services/powershell-runner";
import { MetricsParser } from "./parsers/metrics-parser";
import {
  createSystemInfoPanel,
  updateSystemInfoPanel,
} from "./ui/system-info-panel";
import { createChartsPanel, updateCharts } from "./ui/charts-panel";
import { createDiskTablePanel, updateDiskTable } from "./ui/disk-table-panel";
import type { SystemInfo } from "./types/index";

const screen = blessed.screen({
  smartCSR: true,
  autoPadding: true,
  title: "bluescreen-dodger",
  fullUnicode: true,
  style: {
    bg: "black",
    fg: "green",
  },
});

screen.key(["C-c", "q", "escape"], () => {
  process.exit(0);
});

void new contrib.grid({
  rows: 12,
  cols: 12,
  screen,
});

const cpuData: [number, number][] = [];
const ramData: [number, number][] = [];

async function main() {
  console.log("Initializing bluescreen-dodger...");

  console.log("Fetching system info...");
  const systemInfoJson = await runPowerShellOnce("get-system-info.ps1");
  const systemInfo: SystemInfo = JSON.parse(systemInfoJson);

  console.log("  Hostname: " + systemInfo.hostname);
  console.log("  OS: " + systemInfo.os);
  console.log("  CPU: " + systemInfo.cpu);

  const systemPanel = createSystemInfoPanel(screen, {
    row: 0,
    col: 0,
    rowSpan: 8,
    colSpan: 4,
  });
  updateSystemInfoPanel(systemPanel, systemInfo);

  const { cpuChart, ramChart } = createChartsPanel({
    parent: screen,
    row: 0,
    col: 4,
    rowSpan: 8,
    colSpan: 8,
    totalMemoryGB: systemInfo.totalMemory,
  });

  const { table: diskTable } = createDiskTablePanel(screen, {
    row: 8,
    col: 0,
    rowSpan: 4,
    colSpan: 12,
  });

  screen.render();

  console.log("Starting metrics stream...");

  const parser = new MetricsParser();
  let metricsCount = 0;

  const metricsStream = spawnPowerShellStream("get-metrics.ps1");

  (async () => {
    try {
      for await (const chunk of metricsStream) {
        for (const metrics of parser.parse(chunk)) {
          metricsCount++;

          updateCharts(cpuChart, ramChart, metrics, cpuData, ramData);
          updateDiskTable(diskTable, metrics);

          if (metricsCount % 1 === 0) {
            screen.render();
          }
        }
      }
    } catch (err) {
      console.error("Metrics stream error:", err);
      process.exit(1);
    }
  })();

  setInterval(() => {
    screen.render();
  }, 500);
}

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
  process.exit(1);
});

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
