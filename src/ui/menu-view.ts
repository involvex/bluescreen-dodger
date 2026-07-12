// ui/menu-view.ts
// Main menu view

import blessed from "blessed";
import type contrib from "blessed-contrib";
import { getProcessCount } from "../services/process-service.ts";

export function createMenuView(
  grid: contrib.grid,
  hostname: string,
): blessed.Widgets.BoxElement {
  const processCount = getProcessCount();

  const content = [
    "",
    "{bold}{cyan-fg}  bluescreen-dodger{/cyan-fg}{/bold}",
    "{green-fg}  Windows TUI — winfetch + gtop + Task Manager{/green-fg}",
    "",
    "  {cyan-fg}Host:{/cyan-fg} {green-fg}" + hostname + "{/green-fg}",
    "  {cyan-fg}Processes:{/cyan-fg} {green-fg}" + processCount + "{/green-fg}",
    "",
    "  {bold}Select a view:{/bold}",
    "",
    "  {cyan-fg}[1]{/cyan-fg} Dashboard      {green-fg}CPU/RAM charts, network, processes{/green-fg}",
    "  {cyan-fg}[2]{/cyan-fg} Task Manager   {green-fg}Full process list, kill, ports{/green-fg}",
    "  {cyan-fg}[3]{/cyan-fg} Disk I/O       {green-fg}Per-drive read/write, active time{/green-fg}",
    "  {cyan-fg}[4]{/cyan-fg} Speed Test     {green-fg}Ping, download, upload{/green-fg}",
    "  {cyan-fg}[5]{/cyan-fg} System Info    {green-fg}Static winfetch-style info{/green-fg}",
    "",
    "  {cyan-fg}[m]{/cyan-fg} Menu (from any view)",
    "",
    "  {cyan-fg}[q]{/cyan-fg} Quit",
  ].join("\n");

  return grid.set(0, 0, 11, 12, blessed.box, {
    label: " {bold}{cyan-fg}Menu{/cyan-fg} ",
    border: { type: "line", fg: "cyan" },
    style: {
      fg: "green",
      bg: "black",
      border: { fg: "cyan" },
    },
    tags: true,
    content,
  }) as blessed.Widgets.BoxElement;
}
