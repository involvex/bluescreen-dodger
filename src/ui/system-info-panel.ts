// ui/system-info-panel.ts
// winfetch-style system info content

import blessed from "blessed";
import type { SystemInfo } from "../types/index.ts";

/**
 * Formats system info as blessed tagged string lines.
 */
export function formatSystemInfoContent(info: SystemInfo): string {
  const lines: string[] = [
    "{bold}{cyan-fg}■{/cyan-fg} {bold}{green-fg}" +
      info.hostname +
      "{/green-fg}{/bold}",
    "",
    "{cyan-fg}OS{/cyan-fg}     {green-fg}" + info.os + "{/green-fg}",
    "{cyan-fg}Kernel{/cyan-fg}  {green-fg}" + info.kernel + "{/green-fg}",
    "{cyan-fg}Uptime{/cyan-fg}  {green-fg}" + info.uptime + "{/green-fg}",
    "{cyan-fg}User{/cyan-fg}    {green-fg}" + info.user + "{/green-fg}",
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
    "{cyan-fg}Board{/cyan-fg}",
    "{green-fg}" + info.motherboard + "{/green-fg}",
    "",
    "{cyan-fg}Shell{/cyan-fg}   {green-fg}" + info.shell + "{/green-fg}",
    "{cyan-fg}Memory{/cyan-fg}  {green-fg}" + info.totalMemory + " GB{/green-fg}",
  ];
  return lines.join("\n");
}

/**
 * Creates a full-screen system info box on the grid.
 */
export function createSystemInfoBox(
  grid: import("blessed-contrib").grid,
  info: SystemInfo,
): blessed.Widgets.BoxElement {
  const box = grid.set(0, 0, 11, 12, blessed.box, {
    label: " {bold}{cyan-fg}System Info{/cyan-fg} ",
    border: { type: "line", fg: "cyan" },
    style: {
      fg: "green",
      bg: "black",
      border: { fg: "cyan" },
    },
    tags: true,
    scrollable: true,
    content: formatSystemInfoContent(info),
  }) as blessed.Widgets.BoxElement;

  return box;
}
