// ui/charts-panel.ts
// Top-right panel - CPU and RAM line charts (gtop style)

import contrib from "blessed-contrib";
import blessed from "blessed";
import type { LiveMetrics } from "../types/index";

const MAX_DATA_POINTS = 50;
const CHART_COLORS = {
  cpu: "green",
  ram: "cyan",
};

export interface ChartsPanelOptions {
  parent: blessed.Widgets.Screen;
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  totalMemoryGB: number;
}

/**
 * Creates the CPU/RAM charts panel using blessed-contrib line charts.
 */
export function createChartsPanel(options: ChartsPanelOptions): {
  cpuChart: contrib.Widgets.LineElement;
  ramChart: contrib.Widgets.LineElement;
  container: blessed.Widgets.BoxElement;
} {
  const { parent, row, col, rowSpan, colSpan, totalMemoryGB } = options;

  const container = blessed.box({
    parent,
    row,
    col,
    rowSpan,
    colSpan,
    border: { type: "line", fg: "cyan" },
    style: {
      fg: "green",
      bg: "black",
      border: { fg: "cyan" },
    },
  } as any);

  const chartWidth = Math.floor((colSpan - 2) / 2) - 2;
  const chartHeight = rowSpan - 4;

  const cpuChart = contrib.line({
    parent: container,
    left: 0,
    top: 1,
    width: chartWidth,
    height: chartHeight,
    label: " {bold}{cyan-fg}CPU %{/cyan-fg} ",
    style: {
      line: CHART_COLORS.cpu,
      text: "green",
      baseline: "black",
    },
    border: { type: "line", fg: "cyan" },
    xLabelPadding: 0,
    xPadding: 0,
    showLegend: false,
    maxY: 100,
    minY: 0,
  } as any);

  const ramLabel =
    " {bold}{cyan-fg}RAM GB{/cyan-fg} (" + totalMemoryGB.toFixed(1) + " GB)";
  const ramChart = contrib.line({
    parent: container,
    left: chartWidth + 2,
    top: 1,
    width: chartWidth,
    height: chartHeight,
    label: ramLabel,
    style: {
      line: CHART_COLORS.ram,
      text: "green",
      baseline: "black",
    },
    border: { type: "line", fg: "cyan" },
    xLabelPadding: 0,
    xPadding: 0,
    showLegend: false,
    maxY: totalMemoryGB,
    minY: 0,
  } as any);

  return { cpuChart, ramChart, container };
}

/**
 * Updates the charts with new metrics data.
 * Maintains a rolling buffer of MAX_DATA_POINTS.
 */
export function updateCharts(
  cpuChart: contrib.Widgets.LineElement,
  ramChart: contrib.Widgets.LineElement,
  metrics: LiveMetrics,
  cpuData: [number, number][],
  ramData: [number, number][],
): void {
  const now = Date.now();

  cpuData.push([now, metrics.cpu]);
  ramData.push([now, metrics.ram.used]);

  if (cpuData.length > MAX_DATA_POINTS) cpuData.shift();
  if (ramData.length > MAX_DATA_POINTS) ramData.shift();

  // Use setData with the correct format for blessed-contrib line charts
  (cpuChart as any).setData(
    ["CPU"],
    cpuData.map((d) => [d[1], 0]),
  );
  (ramChart as any).setData(
    ["RAM"],
    ramData.map((d) => [d[1], 0]),
  );
}
