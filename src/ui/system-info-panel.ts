// ui/system-info-panel.ts
// Left panel - displays static system info in winfetch style

import blessed from "blessed";
import type { SystemInfo } from "../types/index";

export interface SystemInfoPanelOptions {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
}

/**
 * Creates the left-side system info panel (winfetch style).
 */
export function createSystemInfoPanel(
  screen: blessed.Widgets.Screen,
  options: SystemInfoPanelOptions,
): blessed.Widgets.BoxElement {
  const panel = blessed.box({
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
    tags: true,
  } as any);

  return panel;
}

/**
 * Updates the system info panel content with formatted data.
 */
export function updateSystemInfoPanel(
  panel: blessed.Widgets.BoxElement,
  info: SystemInfo,
): void {
  const lines: string[] = [
    "{bold}{cyan-fg}■{/cyan-fg} {bold}{green-fg}" +
      info.hostname +
      "{/green-fg}{/bold}",
    "",
    "{cyan-fg}OS{/cyan-fg}     {green-fg}" + info.os + "{/green-fg}",
    "{cyan-fg}Kernel{/cyan-fg}  {green-fg}" + info.kernel + "{/green-fg}",
    "{cyan-fg}Uptime{/cyan-fg}  {green-fg}" + info.uptime + "{/green-fg}",
    "",
    "{cyan-fg}CPU{/cyan-fg}     {green-fg}" + info.cpu + "{/green-fg}",
    "{cyan-fg}Cores{/cyan-fg}   {green-fg}" +
      info.cpuCores +
      " cores, " +
      info.cpuThreads +
      " threads{/green-fg}",
    "",
    "{cyan-fg}GPU{/cyan-fg}     {green-fg}" + info.gpu + "{/green-fg}",
    "",
    "{cyan-fg}Motherboard{/cyan-fg}",
    "{green-fg}" + info.motherboard + "{/green-fg}",
    "",
    "{cyan-fg}Shell{/cyan-fg}   {green-fg}" + info.shell + "{/green-fg}",
    "{cyan-fg}Memory{/cyan-fg}  {green-fg}" +
      info.totalMemory +
      " GB{/green-fg}",
  ];

  panel.setContent(lines.join("\n"));
}
