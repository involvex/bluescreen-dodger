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

const cpuData: [number, number][] = [];
const ramData: [number, number][] = [];

async function runWithoutUI() {
  console.log("No TTY detected - running in headless mode...\n");

  console.log("Fetching system info...");
  const systemInfoJson = await runPowerShellOnce("get-system-info.ps1");
  const systemInfo: SystemInfo = JSON.parse(systemInfoJson);
  console.log(JSON.stringify(systemInfo, null, 2));

  console.log("\nFetching live metrics (3 samples with 2s timeout)...");
  const parser = new MetricsParser();
  let count = 0;
  let gotData = false;

  const timeoutPromise = new Promise<void>((resolve) => {
    setTimeout(() => {
      if (!gotData) {
        console.log("(timeout waiting for metrics)");
        resolve();
      }
    }, 2000);
  });

  try {
    const metricsStream = spawnPowerShellStream("get-metrics.ps1");
    const streamPromise = (async () => {
      for await (const chunk of metricsStream) {
        for (const metrics of parser.parse(chunk)) {
          gotData = true;
          console.log(
            "CPU:",
            metrics.cpu + "%",
            "RAM:",
            metrics.ram.used + "/" + metrics.ram.total + " GB",
          );
          if (++count >= 3) {
            console.log(
              "\nHeadless mode complete. Run in a real terminal for full TUI.",
            );
            process.exit(0);
          }
        }
      }
    })();

    await Promise.race([streamPromise, timeoutPromise]);
  } catch (err: any) {
    console.log("Metrics stream error:", err);
  }

  console.log("\nHeadless mode complete. Run in a real terminal for full TUI.");
  process.exit(0);
}

async function main() {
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

  const debugBox = blessed.box({
    parent: screen,
    top: 0,
    left: 0,
    width: "100%",
    height: 1,
    style: { fg: "yellow", bg: "black" } as any,
    content:
      " Terminal: " +
      (process.stdout.columns || "unknown") +
      "x" +
      (process.stdout.rows || "unknown") +
      " ",
  });

  const loadingBox = blessed.box({
    parent: screen,
    top: 5,
    left: 5,
    width: 30,
    height: 3,
    border: { type: "line", fg: "cyan" } as any,
    style: { fg: "green", bg: "black" } as any,
    content: "{center}Loading (fetching info)...{/center}",
  });
  screen.render();

  let systemInfo: SystemInfo;
  try {
    loadingBox.setContent("{center}Loading (running PS)...{/center}");
    screen.render();
    const systemInfoJson = await runPowerShellOnce("get-system-info.ps1");
    loadingBox.setContent("{center}Loading (parsing)...{/center}");
    screen.render();
    systemInfo = JSON.parse(systemInfoJson);
  } catch (err) {
    console.error("Failed to fetch system info:", err);
    process.exit(1);
  }

  loadingBox.setContent("{center}Creating panels...{/center}");
  screen.render();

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

  loadingBox.destroy();
  debugBox.destroy();

  screen.render();
  console.log("TUI initialized, starting metrics...");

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
