// ui/dashboard-view.ts
// gtop-like dashboard layout

import blessed from "blessed";
import contrib from "blessed-contrib";
import type { MetricsSampler } from "../services/sysmon-service.ts";
import { getTopProcessRows } from "../services/process-service.ts";
import type {
  DashboardPanelVisibility,
  LiveMetrics,
  ProcessRow,
  SystemInfo,
} from "../types/index.ts";
import { chartColor, humanFileSize, truncate } from "./utils.ts";

const MAX_POINTS = 60;

export interface DashboardWidgets {
  cpuLine: contrib.Widgets.LineElement;
  perCoreBox: blessed.Widgets.BoxElement;
  memLine: contrib.Widgets.LineElement;
  memDonut: contrib.Widgets.DonutElement;
  swapDonut: contrib.Widgets.DonutElement;
  netSpark: contrib.Widgets.SparklineElement;
  diskDonut: contrib.Widgets.DonutElement;
  procTable: contrib.Widgets.TableElement;
}

export interface DashboardState {
  cpuHistory: number[][];
  memHistory: number[][];
  netHistory: number[][];
  panels: DashboardPanelVisibility;
}

export function createDashboardView(
  grid: contrib.grid,
  _systemInfo: SystemInfo,
): { widgets: DashboardWidgets; state: DashboardState } {
  const cpuLine = grid.set(0, 0, 4, 8, contrib.line, {
    showNthLabel: 5,
    maxY: 100,
    label: " CPU History ",
    showLegend: true,
    style: { line: "green", text: "green", baseline: "black" },
    border: { type: "line", fg: "cyan" },
  }) as contrib.Widgets.LineElement;

  const perCoreBox = grid.set(0, 8, 4, 4, blessed.box, {
    label: " Per-Core ",
    border: { type: "line", fg: "cyan" },
    style: { fg: "green", bg: "black", border: { fg: "cyan" } },
    tags: true,
    content: "",
  }) as blessed.Widgets.BoxElement;

  const memLine = grid.set(4, 0, 4, 8, contrib.line, {
    showNthLabel: 5,
    maxY: 100,
    label: " Memory History ",
    showLegend: true,
    style: { line: "cyan", text: "green", baseline: "black" },
    border: { type: "line", fg: "cyan" },
  }) as contrib.Widgets.LineElement;

  const memDonut = grid.set(4, 8, 2, 4, contrib.donut, {
    radius: 8,
    arcWidth: 3,
    yPadding: 2,
    remainColor: "black",
    label: "Memory",
  }) as contrib.Widgets.DonutElement;

  const swapDonut = grid.set(6, 8, 2, 4, contrib.donut, {
    radius: 8,
    arcWidth: 3,
    yPadding: 2,
    remainColor: "black",
    label: "Commit",
  }) as contrib.Widgets.DonutElement;

  const netSpark = grid.set(8, 0, 2, 6, contrib.sparkline, {
    label: " Network History ",
    tags: true,
    style: { fg: "blue" },
    border: { type: "line", fg: "cyan" },
  }) as contrib.Widgets.SparklineElement;

  const diskDonut = grid.set(8, 6, 2, 6, contrib.donut, {
    radius: 8,
    arcWidth: 3,
    yPadding: 2,
    remainColor: "black",
    label: "Primary Disk",
  }) as contrib.Widgets.DonutElement;

  const procTable = grid.set(10, 0, 1, 12, contrib.table, {
    keys: false,
    label: " Top Processes ",
    columnSpacing: 1,
    columnWidth: [7, 28, 7, 7],
    fg: "green",
    border: { type: "line", fg: "cyan" },
  }) as contrib.Widgets.TableElement;

  const coreCount = 8;
  const state: DashboardState = {
    cpuHistory: Array.from({ length: coreCount }, () => []),
    memHistory: [[], []],
    netHistory: [[], []],
    panels: {
      cpu: true,
      mem: true,
      net: true,
      disk: true,
      procs: true,
    },
  };

  return {
    widgets: {
      cpuLine,
      perCoreBox,
      memLine,
      memDonut,
      swapDonut,
      netSpark,
      diskDonut,
      procTable,
    },
    state,
  };
}

function buildPerCoreContent(perCore: number[]): string {
  return perCore
    .map((load, i) => {
      const color = chartColor(i);
      const bar =
        "█".repeat(Math.round(load / 5)) + "·".repeat(20 - Math.round(load / 5));
      return `{${color}-fg}CPU${i + 1}{/${color}-fg} ${bar} ${load.toFixed(1)}%`;
    })
    .join("\n");
}

export function updateDashboard(
  widgets: DashboardWidgets,
  state: DashboardState,
  metrics: LiveMetrics,
  topProcs: ProcessRow[],
): void {
  const { panels } = state;

  // CPU line - total usage
  if (panels.cpu) {
    widgets.cpuLine.show();
    widgets.perCoreBox.show();

    const cpuData = state.cpuHistory[0] ?? (state.cpuHistory[0] = []);
    cpuData.push(metrics.cpu);
    if (cpuData.length > MAX_POINTS) cpuData.shift();

    const series = metrics.perCore.slice(0, 8).map((load, i) => {
      const hist = state.cpuHistory[i] ?? (state.cpuHistory[i] = []);
      hist.push(load);
      if (hist.length > MAX_POINTS) hist.shift();
      return {
        title: `CPU${i + 1} ${load.toFixed(1)}%`,
        style: { line: chartColor(i) },
        x: hist.map((_, idx) => idx),
        y: [...hist],
      };
    });

    if (series.length > 0) {
      (widgets.cpuLine as unknown as { setData: (d: unknown) => void }).setData(series);
    }
    widgets.perCoreBox.setContent(buildPerCoreContent(metrics.perCore));
  } else {
    widgets.cpuLine.hide();
    widgets.perCoreBox.hide();
  }

  // Memory
  if (panels.mem) {
    widgets.memLine.show();
    widgets.memDonut.show();
    widgets.swapDonut.show();

    state.memHistory[0]!.push(metrics.ram.pct);
    state.memHistory[1]!.push(metrics.ram.swapPct);
    if (state.memHistory[0]!.length > MAX_POINTS) state.memHistory[0]!.shift();
    if (state.memHistory[1]!.length > MAX_POINTS) state.memHistory[1]!.shift();

    (widgets.memLine as unknown as { setData: (d: unknown) => void }).setData([
      {
        title: "Memory",
        style: { line: chartColor(0) },
        x: state.memHistory[0]!.map((_, i) => i),
        y: [...state.memHistory[0]!],
      },
      {
        title: "Commit",
        style: { line: chartColor(1) },
        x: state.memHistory[1]!.map((_, i) => i),
        y: [...state.memHistory[1]!],
      },
    ]);

    (widgets.memDonut as unknown as { setData: (d: unknown) => void }).setData([
      {
        percent: metrics.ram.pct / 100,
        label: `${metrics.ram.used} / ${metrics.ram.total} GB`,
        color: chartColor(0),
      },
    ]);

    (widgets.swapDonut as unknown as { setData: (d: unknown) => void }).setData([
      {
        percent: metrics.ram.swapPct / 100,
        label: `${metrics.ram.swapPct.toFixed(0)}% commit`,
        color: chartColor(1),
      },
    ]);
  } else {
    widgets.memLine.hide();
    widgets.memDonut.hide();
    widgets.swapDonut.hide();
  }

  // Network
  if (panels.net) {
    widgets.netSpark.show();
    state.netHistory[0]!.push(metrics.network.inBytesPerSecond);
    state.netHistory[1]!.push(metrics.network.outBytesPerSecond);
    if (state.netHistory[0]!.length > MAX_POINTS) state.netHistory[0]!.shift();
    if (state.netHistory[1]!.length > MAX_POINTS) state.netHistory[1]!.shift();

    const rxLabel =
      "{bold}Download:{/bold} " + humanFileSize(metrics.network.inBytesPerSecond, true);
    const txLabel =
      "{bold}Upload:{/bold}   " +
      humanFileSize(metrics.network.outBytesPerSecond, true);

    widgets.netSpark.setData(
      [rxLabel, txLabel],
      [state.netHistory[0]!, state.netHistory[1]!],
    );
  } else {
    widgets.netSpark.hide();
  }

  // Disk
  if (panels.disk) {
    widgets.diskDonut.show();
    const primary = metrics.disks[0];
    if (primary) {
      const usedPct = primary.time / 100 || 0;
      (widgets.diskDonut as unknown as { setData: (d: unknown) => void }).setData([
        {
          percent: Math.min(usedPct, 1),
          label: `${primary.drive} ${humanFileSize(primary.reads, true)} read`,
          color: chartColor(5),
        },
      ]);
    }
  } else {
    widgets.diskDonut.hide();
  }

  // Processes
  if (panels.procs) {
    widgets.procTable.show();
    const rows = topProcs.map((p) => [
      String(p.pid),
      truncate(p.name, 28),
      " " + p.cpu.toFixed(1),
      p.mem.toFixed(1),
    ]);
    widgets.procTable.setData({
      headers: ["PID", "Command", "%CPU", "%MEM"],
      data: rows,
    });
  } else {
    widgets.procTable.hide();
  }
}

export function toggleDashboardPanel(
  state: DashboardState,
  key: string,
): DashboardPanelVisibility {
  const map: Record<string, keyof DashboardPanelVisibility> = {
    a: "cpu",
    b: "mem",
    c: "net",
    d: "disk",
    e: "procs",
  };
  const panel = map[key];
  if (panel) {
    state.panels[panel] = !state.panels[panel];
  }
  return state.panels;
}

export function refreshDashboardProcesses(
  sampler: MetricsSampler,
  limit = 15,
): ProcessRow[] {
  return getTopProcessRows(sampler.sampleProcesses(limit), limit);
}
