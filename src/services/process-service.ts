// services/process-service.ts
// Process list, port mapping, and kill operations

import { memory, processes, sessions, tcpSockets } from "@bun-win32/sysmon";
import fkill from "fkill";
import type { ProcessRow, ProcessSortField } from "../types/index.ts";

export interface ProcessSampleRow {
  pid: number;
  cpuPercent: number;
  name: string;
  workingSetBytes: number;
}

let cachedPortsByPid = new Map<number, number[]>();
let lastPortFetch = 0;
const PORT_REFRESH_MS = 3000;

function refreshPortMap(): Map<number, number[]> {
  const now = Date.now();
  if (now - lastPortFetch < PORT_REFRESH_MS) {
    return cachedPortsByPid;
  }
  lastPortFetch = now;

  const map = new Map<number, number[]>();
  try {
    const sockets = tcpSockets({ resolveProcessNames: true });
    for (const sock of sockets) {
      if (sock.stateName !== "LISTEN" && sock.state !== 2) continue;
      const ports = map.get(sock.pid) ?? [];
      if (!ports.includes(sock.localPort)) {
        ports.push(sock.localPort);
      }
      map.set(
        sock.pid,
        ports.sort((a, b) => a - b),
      );
    }
  } catch {
    /* ignore */
  }
  cachedPortsByPid = map;
  return map;
}

function sessionUserById(): Map<number, string> {
  const map = new Map<number, string>();
  try {
    for (const session of sessions()) {
      map.set(session.sessionId, session.userName || "-");
    }
  } catch {
    /* ignore */
  }
  return map;
}

function formatPorts(ports: number[]): string {
  if (ports.length === 0) return "-";
  return ports.slice(0, 5).join(", ") + (ports.length > 5 ? "..." : "");
}

function sampleToRow(
  s: ProcessSampleRow,
  portMap: Map<number, number[]>,
  sessionMap: Map<number, string>,
  totalMem: number,
  sessionIdByPid: Map<number, number>,
): ProcessRow {
  const sessionId = sessionIdByPid.get(s.pid);
  return {
    pid: s.pid,
    name: s.name,
    cpu: Math.round(s.cpuPercent * 10) / 10,
    mem: Math.round((s.workingSetBytes / totalMem) * 1000) / 10,
    user: sessionId !== undefined ? (sessionMap.get(sessionId) ?? "-") : "-",
    ports: formatPorts(portMap.get(s.pid) ?? []),
  };
}

/**
 * Builds process rows from full process list enriched with ProcessSampler CPU data.
 */
export function buildFullProcessList(
  sampled: ProcessSampleRow[],
  options?: {
    searchQuery?: string;
    sortField?: ProcessSortField;
    reverse?: boolean;
    limit?: number;
  },
): ProcessRow[] {
  const portMap = refreshPortMap();
  const sessionMap = sessionUserById();
  const totalMem = Number(memory().totalPhysicalBytes);
  const cpuMap = new Map(sampled.map((s) => [s.pid, s]));
  const limit = options?.limit ?? 40;

  let rows = processes().map((p) => {
    const sample = cpuMap.get(p.pid);
    return {
      pid: p.pid,
      name: p.name,
      cpu: sample ? Math.round(sample.cpuPercent * 10) / 10 : 0,
      mem: Math.round((p.workingSetBytes / totalMem) * 1000) / 10,
      user: sessionMap.get(p.sessionId) ?? "-",
      ports: formatPorts(portMap.get(p.pid) ?? []),
    };
  });

  const searchQuery = options?.searchQuery ?? "";
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    rows = rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.pid.toString().includes(q) ||
        r.ports.includes(q),
    );
  }

  const sortField = options?.sortField ?? "cpu";
  const reverse = options?.reverse ?? true;

  rows.sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "name":
        cmp = a.name.localeCompare(b.name);
        break;
      case "pid":
        cmp = a.pid - b.pid;
        break;
      case "mem":
        cmp = a.mem - b.mem;
        break;
      case "cpu":
        cmp = a.cpu - b.cpu;
        break;
    }
    return reverse ? -cmp : cmp;
  });

  return rows.slice(0, limit);
}

/**
 * Builds process rows from ProcessSampler output.
 */
export function buildProcessRows(
  sampled: ProcessSampleRow[],
  options?: { searchQuery?: string; sortField?: ProcessSortField; reverse?: boolean },
): ProcessRow[] {
  const portMap = refreshPortMap();
  const sessionMap = sessionUserById();
  const totalMem = Number(memory().totalPhysicalBytes);

  const sessionIdByPid = new Map<number, number>();
  for (const p of processes()) {
    sessionIdByPid.set(p.pid, p.sessionId);
  }

  let rows = sampled.map((s) =>
    sampleToRow(s, portMap, sessionMap, totalMem, sessionIdByPid),
  );

  const searchQuery = options?.searchQuery ?? "";
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    rows = rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.pid.toString().includes(q) ||
        r.ports.includes(q),
    );
  }

  const sortField = options?.sortField ?? "cpu";
  const reverse = options?.reverse ?? false;

  rows.sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "name":
        cmp = a.name.localeCompare(b.name);
        break;
      case "pid":
        cmp = a.pid - b.pid;
        break;
      case "mem":
        cmp = a.mem - b.mem;
        break;
      case "cpu":
        cmp = a.cpu - b.cpu;
        break;
    }
    return reverse ? -cmp : cmp;
  });

  return rows;
}

/**
 * Gets top processes for dashboard compact table.
 */
export function getTopProcessRows(
  sampled: ProcessSampleRow[],
  limit = 15,
): ProcessRow[] {
  return buildProcessRows(sampled.slice(0, limit));
}

/**
 * Kills a process by PID.
 */
export async function killProcess(pid: number): Promise<void> {
  if (pid <= 0 || pid === process.pid) {
    throw new Error("Cannot kill this process");
  }
  await fkill(pid, { force: true, tree: true });
}

export function invalidatePortCache(): void {
  lastPortFetch = 0;
}

export function getProcessCount(): number {
  return processes().length;
}
