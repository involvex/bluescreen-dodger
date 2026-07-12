// ui/task-manager-view.ts
// Full-screen process table with kill/search/sort

import contrib from "blessed-contrib";
import type blessed from "blessed";
import type { ProcessRow, ProcessSortField } from "../types/index.ts";
import { truncate } from "./utils.ts";

export interface TaskManagerState {
  sortField: ProcessSortField;
  reverse: boolean;
  searchQuery: string;
  searchMode: boolean;
  selectedPid: number | null;
}

export function createTaskManagerView(
  grid: contrib.grid,
  processCount: number,
): {
  table: contrib.Widgets.TableElement;
  header: blessed.Widgets.BoxElement;
  state: TaskManagerState;
} {
  const header = grid.set(0, 0, 1, 12, "box", {
    content:
      " {green-fg}← [m] or Esc for menu{/green-fg}" +
      "  {bold}{cyan-fg}—— Task Manager ——{/cyan-fg} ({green-fg}" +
      processCount +
      " processes{/green-fg})" +
      "  {green-fg}Sort: [C]CPU [M]MEM [N]NAME [P]PID{/green-fg}",
    style: { fg: "green", bg: "black" },
    tags: true,
  }) as blessed.Widgets.BoxElement;

  const table = grid.set(1, 0, 10, 12, contrib.table, {
    keys: true,
    fg: "green",
    interactive: true,
    columnSpacing: 2,
    columnWidth: [8, 28, 8, 8, 12, 20],
    border: { type: "line", fg: "cyan" },
    style: {
      header: { fg: "cyan", bold: true },
      cell: { fg: "green" },
      border: { fg: "cyan" },
    },
  }) as contrib.Widgets.TableElement;

  table.focus();

  return {
    table,
    header,
    state: {
      sortField: "cpu",
      reverse: true,
      searchQuery: "",
      searchMode: false,
      selectedPid: null,
    },
  };
}

export function updateTaskManagerTable(
  table: contrib.Widgets.TableElement,
  rows: ProcessRow[],
  state: TaskManagerState,
): void {
  const sortIndex: Record<ProcessSortField, number> = {
    pid: 0,
    name: 1,
    cpu: 2,
    mem: 3,
  };

  const headers = ["PID", "Name", "CPU", "MEM", "USER", "PORTS"];
  const arrow = state.reverse ? "▲" : "▼";
  headers[sortIndex[state.sortField]] += arrow;

  const data = rows.map((p) => [
    "{green-fg}" + p.pid + "{/green-fg}",
    "{green-fg}" + truncate(p.name, 28) + "{/green-fg}",
    "{cyan-fg}" + p.cpu.toFixed(1) + "{/cyan-fg}",
    "{cyan-fg}" + p.mem.toFixed(1) + "{/cyan-fg}",
    "{green-fg}" + p.user + "{/green-fg}",
    "{magenta-fg}" + p.ports + "{/magenta-fg}",
  ]);

  const savedPid = state.selectedPid;
  table.setData({ headers, data });

  if (savedPid && rows.length > 0) {
    const idx = rows.findIndex((r) => r.pid === savedPid);
    if (idx >= 0) {
      (table as unknown as { rows: { selected: number } }).rows.selected = idx;
    }
  } else if (rows.length > 0) {
    (table as unknown as { rows: { selected: number } }).rows.selected = 0;
    state.selectedPid = rows[0]!.pid;
  }

  table.screen.render();
}

export function getSelectedPid(
  table: contrib.Widgets.TableElement,
  rows: ProcessRow[],
): number | null {
  const selected = (table as unknown as { rows: { selected: number } }).rows.selected;
  if (rows[selected]) return rows[selected]!.pid;
  return null;
}

export function cycleTaskManagerSort(
  state: TaskManagerState,
  field: ProcessSortField,
): void {
  if (state.sortField === field) {
    state.reverse = !state.reverse;
  } else {
    state.sortField = field;
    state.reverse = field === "name" ? false : true;
  }
}

export function updateTaskManagerHeader(
  header: blessed.Widgets.BoxElement,
  processCount: number,
  searchQuery?: string,
): void {
  let content =
    " {green-fg}← [m] or Esc for menu{/green-fg}" +
    "  {bold}{cyan-fg}—— Task Manager ——{/cyan-fg} ({green-fg}" +
    processCount +
    " processes{/green-fg})";

  if (searchQuery) {
    content += "  {yellow-fg}Filter: " + searchQuery + "{/yellow-fg}";
  } else {
    content += "  {green-fg}Sort: [C]CPU [M]MEM [N]NAME [P]PID{/green-fg}";
  }

  header.setContent(content);
}
