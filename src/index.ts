// index.ts
// Main entry point for bluescreen-dodger TUI
// Combines winfetch + gtop + Task Manager disk metrics

import blessed from "blessed";
import contrib from "blessed-contrib";
import { getSystemInfo, watchLiveMetrics } from "./services/system-service";
import {
  createSystemInfoPanel,
  updateSystemInfoPanel,
} from "./ui/system-info-panel";
import { createChartsPanel, updateCharts } from "./ui/charts-panel";
import { createDiskTablePanel, updateDiskTable } from "./ui/disk-table-panel";
import type { SystemInfo } from "./types/index";

const cpuData: [number, number][] = [];
const ramData: [number, number][] = [];

async function runWithoutUI() {
  console.log("No TTY detected - running in headless mode...\n");

  console.log("Fetching system info...");
  const systemInfo = await getSystemInfo();
  console.log(JSON.stringify(systemInfo, null, 2));

  console.log("\nFetching live metrics (3 samples with 3s timeout)...");
  const metrics = watchLiveMetrics(systemInfo.totalMemory);
  let count = 0;
  let gotData = false;

  const timeoutPromise = new Promise<void>((resolve) => {
    setTimeout(() => {
      if (!gotData) {
        console.log("(timeout waiting for metrics)");
        resolve();
      }
    }, 3000);
  });

  const streamPromise = (async () => {
    for await (const m of metrics) {
      gotData = true;
      console.log(
        "CPU:",
        m.cpu + "%",
        "RAM:",
        m.ram.used + "/" + m.ram.total + " GB",
      );
      if (++count >= 3) {
        console.log(
          "\nHeadless mode complete. Run in a real terminal for full TUI.",
        );
        process.exit(0);
      }
    }
  })();

  await Promise.race([streamPromise, timeoutPromise]);
  process.exit(0);
}

async function main() {
  let systemInfo: SystemInfo;
  try {
    systemInfo = await getSystemInfo();
  } catch (err) {
    console.error("Failed to fetch system info:", err);
    process.exit(1);
  }

  let screen: blessed.Widgets.Screen | undefined;

  try {
    screen = blessed.screen({
      smartCSR: true,
      autoPadding: false,
      title: "bluescreen-dodger",
      fullUnicode: true,
      dockBorders: true,
    });
  } catch (err) {
    console.error("Cannot initialize TUI:", (err as Error).message);
    await runWithoutUI();
    return;
  }

  if (!screen) {
    await runWithoutUI();
    return;
  }

  screen.key(["C-c", "q", "escape"], () => {
    process.exit(0);
  });

  void new contrib.grid({
    rows: 12,
    cols: 12,
    screen,
  });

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

  let metricsCount = 0;
  const metrics = watchLiveMetrics(systemInfo.totalMemory);

  (async () => {
    try {
      for await (const m of metrics) {
        metricsCount++;

        updateCharts(cpuChart, ramChart, m, cpuData, ramData);
        updateDiskTable(diskTable, m);

        screen.render();
      }
    } catch (err) {
      console.error("Metrics stream error:", err);
      process.exit(1);
    }
  })();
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
