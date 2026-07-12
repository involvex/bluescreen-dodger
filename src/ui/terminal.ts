// ui/terminal.ts
// Windows terminal dimension bootstrap for blessed

import { execSync } from "node:child_process";

export interface TerminalSize {
  width: number;
  height: number;
}

/**
 * Returns valid terminal dimensions for blessed-contrib (drawille needs width%2==0, height%4==0).
 */
export function getValidTerminalSize(): TerminalSize {
  let columns = 80;
  let rows = 24;

  try {
    if (process.stdout.columns) columns = process.stdout.columns;
    if (process.stdout.rows) rows = process.stdout.rows;
  } catch {
    /* ignore */
  }

  try {
    if (process.stdout.getWindowSize) {
      const size = process.stdout.getWindowSize();
      if (size?.[0]) columns = size[0];
      if (size?.[1]) rows = size[1];
    }
  } catch {
    /* ignore */
  }

  if (process.platform === "win32") {
    try {
      const result = execSync(
        'powershell -NoProfile -Command "Write-Output (Get-Host).UI.RawUI.BufferSize.Width; Write-Output (Get-Host).UI.RawUI.BufferSize.Height"',
        { encoding: "utf8", timeout: 1000 },
      );
      const dims = result
        .trim()
        .split(/\r?\n/)
        .map((x) => parseInt(x.trim(), 10));
      if (dims.length >= 2 && dims[0] > 0) columns = dims[0];
      if (dims.length >= 2 && dims[1] > 0) rows = dims[1];
    } catch {
      columns = 120;
      rows = 30;
    }
  }

  try {
    if (!process.stdout.columns) process.stdout.columns = columns;
    if (!process.stdout.rows) process.stdout.rows = rows;
  } catch {
    /* ignore */
  }

  return {
    width: Math.floor(Math.max(columns, 40) / 2) * 2,
    height: Math.floor(Math.max(rows, 12) / 4) * 4,
  };
}
