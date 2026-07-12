// ui/view-router.ts
// Menu + view switching orchestrator

import blessed from "blessed";
import contrib from "blessed-contrib";
import {
  buildFullProcessList,
  getProcessCount,
  killProcess,
} from "../services/process-service.ts";
import { runSpeedTest } from "../services/speed-test-service.ts";
import {
  createMetricsSampler,
  getSystemInfo,
  type MetricsSampler,
} from "../services/sysmon-service.ts";
import type {
  LiveMetrics,
  SpeedTestState,
  SystemInfo,
  ViewId,
} from "../types/index.ts";
import {
  createDashboardView,
  refreshDashboardProcesses,
  toggleDashboardPanel,
  updateDashboard,
  type DashboardState,
  type DashboardWidgets,
} from "./dashboard-view.ts";
import { createDiskTable, updateDiskTable } from "./disk-table-panel.ts";
import {
  createFooter,
  FOOTER_DASHBOARD,
  FOOTER_DISK_IO,
  FOOTER_MENU,
  FOOTER_SPEED_TEST,
  FOOTER_SYSTEM_INFO,
  FOOTER_TASK_MANAGER,
  setFooterContent,
} from "./footer.ts";
import { createMenuView } from "./menu-view.ts";
import { createSpeedTestView, updateSpeedTestView } from "./speed-test-view.ts";
import { createSystemInfoBox } from "./system-info-panel.ts";
import {
  createTaskManagerView,
  cycleTaskManagerSort,
  getSelectedPid,
  updateTaskManagerHeader,
  updateTaskManagerTable,
  type TaskManagerState,
} from "./task-manager-view.ts";
import { getValidTerminalSize } from "./terminal.ts";

const RENDER_INTERVAL_MS = 500;

export class ViewRouter {
  private screen: blessed.Widgets.Screen;
  private grid: contrib.grid;
  private footer: blessed.Widgets.BoxElement;
  private currentView: ViewId = "dashboard";
  private systemInfo: SystemInfo;
  private sampler: MetricsSampler;
  private metricsLoop: ReturnType<typeof setInterval> | null = null;
  private renderLoop: ReturnType<typeof setInterval> | null = null;
  private latestMetrics: LiveMetrics | null = null;
  private speedTestRunning = false;

  // View-specific state
  private dashboardWidgets: DashboardWidgets | null = null;
  private dashboardState: DashboardState | null = null;
  private taskManagerTable: contrib.Widgets.TableElement | null = null;
  private taskManagerHeader: blessed.Widgets.BoxElement | null = null;
  private taskManagerState: TaskManagerState | null = null;
  private taskManagerRows: ReturnType<typeof buildFullProcessList> = [];
  private diskTable: contrib.Widgets.TableElement | null = null;
  private speedTestBox: blessed.Widgets.BoxElement | null = null;
  private searchMode = false;
  private searchQuery = "";

  constructor(systemInfo: SystemInfo, sampler: MetricsSampler) {
    this.systemInfo = systemInfo;
    this.sampler = sampler;

    const termSize = getValidTerminalSize();
    this.screen = blessed.screen({
      smartCSR: true,
      terminal: "xterm-256color",
      title: "bluescreen-dodger",
      fullUnicode: true,
      width: termSize.width,
      height: termSize.height,
      forceTTY: true,
    });

    (this.screen as unknown as { style: { bg: string; fg: string } }).style = {
      bg: "black",
      fg: "green",
    };

    this.grid = new contrib.grid({
      rows: 11,
      cols: 12,
      screen: this.screen,
    });

    this.footer = createFooter(this.screen, FOOTER_DASHBOARD);
    this.bindGlobalKeys();
    this.navigate("dashboard");
    this.startRenderLoop();
  }

  private bindGlobalKeys(): void {
    this.screen.key(["C-c"], () => {
      this.cleanup();
      process.exit(0);
    });

    this.screen.key(["q"], () => {
      if (this.searchMode) return;
      this.cleanup();
      process.exit(0);
    });

    this.screen.key(["m"], () => {
      if (this.searchMode) return;
      if (this.currentView !== "menu") {
        this.showMenu();
      }
    });

    this.screen.key(["escape"], () => {
      if (this.currentView !== "menu") {
        if (this.searchMode) {
          this.searchMode = false;
          this.searchQuery = "";
          if (this.taskManagerState) {
            this.taskManagerState.searchQuery = "";
            this.taskManagerState.searchMode = false;
          }
          this.refreshTaskManager();
          setFooterContent(this.footer, FOOTER_TASK_MANAGER);
          this.screen.render();
          return;
        }
        this.showMenu();
      }
    });

    for (const [key, view] of [
      ["1", "dashboard"],
      ["2", "task-manager"],
      ["3", "disk-io"],
      ["4", "speed-test"],
      ["5", "system-info"],
    ] as const) {
      this.screen.key([key], () => {
        if (this.searchMode) return;
        if (this.currentView === view) return;
        this.navigate(view);
      });
    }

    this.screen.key(["a", "b", "c", "d", "e"], (ch) => {
      if (this.currentView !== "dashboard" || !this.dashboardState) return;
      toggleDashboardPanel(this.dashboardState, ch);
      if (this.latestMetrics) {
        this.renderDashboard(this.latestMetrics);
      }
      this.screen.render();
    });

    this.screen.key(["k"], () => {
      if (this.currentView !== "task-manager" || !this.taskManagerTable) return;
      const pid = getSelectedPid(this.taskManagerTable, this.taskManagerRows);
      if (pid && pid !== process.pid) {
        void killProcess(pid)
          .then(() => {
            setFooterContent(
              this.footer,
              FOOTER_TASK_MANAGER + " {green-fg}Killed PID " + pid + "{/green-fg}",
            );
            this.screen.render();
            setTimeout(() => {
              setFooterContent(this.footer, FOOTER_TASK_MANAGER);
              this.screen.render();
            }, 2000);
          })
          .catch(() => {
            setFooterContent(
              this.footer,
              FOOTER_TASK_MANAGER + " {red-fg}Failed to kill PID " + pid + "{/red-fg}",
            );
            this.screen.render();
            setTimeout(() => {
              setFooterContent(this.footer, FOOTER_TASK_MANAGER);
              this.screen.render();
            }, 2000);
          });
      }
    });

    this.screen.key(["/"], () => {
      if (this.currentView !== "task-manager") return;
      this.searchMode = true;
      this.searchQuery = "";
      if (this.taskManagerState) {
        this.taskManagerState.searchMode = true;
        this.taskManagerState.searchQuery = "";
      }
      setFooterContent(
        this.footer,
        "{bold}Search:{/bold} Type to filter (Esc to clear)",
      );
      this.screen.render();
      this.taskManagerTable?.focus();
    });

    this.screen.key(["C", "M", "N", "P"], (ch) => {
      if (this.currentView !== "task-manager" || this.searchMode) return;
      const fieldMap: Record<string, "cpu" | "mem" | "name" | "pid"> = {
        C: "cpu",
        M: "mem",
        N: "name",
        P: "pid",
      };
      const field = fieldMap[ch];
      if (field && this.taskManagerState) {
        cycleTaskManagerSort(this.taskManagerState, field);
        this.refreshTaskManager();
      }
    });

    this.screen.key(["r"], () => {
      if (this.currentView !== "speed-test" || this.speedTestRunning) return;
      void this.runSpeedTest();
    });

    this.screen.program.on("keypress", (ch, key) => {
      if (!this.searchMode || this.currentView !== "task-manager") return;
      if (key?.name === "return") {
        this.searchMode = false;
        if (this.taskManagerState) this.taskManagerState.searchMode = false;
        setFooterContent(this.footer, FOOTER_TASK_MANAGER);
        this.refreshTaskManager();
        return;
      }
      if (ch && ch.length === 1 && !key?.ctrl && !key?.meta) {
        this.searchQuery += ch;
        if (this.taskManagerState) {
          this.taskManagerState.searchQuery = this.searchQuery;
        }
        updateTaskManagerHeader(
          this.taskManagerHeader!,
          getProcessCount(),
          this.searchQuery,
        );
        this.refreshTaskManager();
        setFooterContent(this.footer, "{bold}Search:{/bold} " + this.searchQuery);
        this.screen.render();
      } else if (key?.name === "backspace" || key?.name === "delete") {
        this.searchQuery = this.searchQuery.slice(0, -1);
        if (this.taskManagerState) {
          this.taskManagerState.searchQuery = this.searchQuery;
        }
        updateTaskManagerHeader(
          this.taskManagerHeader!,
          getProcessCount(),
          this.searchQuery,
        );
        this.refreshTaskManager();
        setFooterContent(this.footer, "{bold}Search:{/bold} " + this.searchQuery);
        this.screen.render();
      }
    });
  }

  private clearView(): void {
    this.stopMetricsLoop();
    for (const child of [...this.screen.children]) {
      if (child !== this.footer) {
        child.destroy();
      }
    }
    this.grid = new contrib.grid({
      rows: 11,
      cols: 12,
      screen: this.screen,
    });
    this.dashboardWidgets = null;
    this.dashboardState = null;
    this.taskManagerTable = null;
    this.taskManagerHeader = null;
    this.taskManagerState = null;
    this.diskTable = null;
    this.speedTestBox = null;
  }

  private navigate(view: ViewId): void {
    this.clearView();
    this.currentView = view;
    this.searchMode = false;
    this.searchQuery = "";

    switch (view) {
      case "dashboard":
        this.showDashboard();
        break;
      case "task-manager":
        this.showTaskManager();
        break;
      case "disk-io":
        this.showDiskIo();
        break;
      case "speed-test":
        this.showSpeedTest();
        break;
      case "system-info":
        this.showSystemInfo();
        break;
      default:
        this.showMenu();
    }
    this.screen.render();
  }

  showMenu(): void {
    this.clearView();
    this.currentView = "menu";
    createMenuView(this.grid, this.systemInfo.hostname);
    setFooterContent(this.footer, FOOTER_MENU);
    this.screen.render();
  }

  private showDashboard(): void {
    const { widgets, state } = createDashboardView(this.grid, this.systemInfo);
    this.dashboardWidgets = widgets;
    this.dashboardState = state;
    setFooterContent(this.footer, FOOTER_DASHBOARD);

    this.startMetricsLoop((metrics) => {
      this.renderDashboard(metrics);
    });
  }

  private renderDashboard(metrics: LiveMetrics): void {
    if (!this.dashboardWidgets || !this.dashboardState) return;
    const topProcs = refreshDashboardProcesses(this.sampler, 15);
    updateDashboard(this.dashboardWidgets, this.dashboardState, metrics, topProcs);
  }

  private showTaskManager(): void {
    const count = getProcessCount();
    const { table, header, state } = createTaskManagerView(this.grid, count);
    this.taskManagerTable = table;
    this.taskManagerHeader = header;
    this.taskManagerState = state;
    setFooterContent(this.footer, FOOTER_TASK_MANAGER);

    table.focus();

    this.startMetricsLoop(() => {
      this.refreshTaskManager();
    });
  }

  private refreshTaskManager(): void {
    if (!this.taskManagerTable || !this.taskManagerState) return;
    const sampled = this.sampler.sampleProcesses(100);
    this.taskManagerRows = buildFullProcessList(sampled, {
      sortField: this.taskManagerState.sortField,
      reverse: this.taskManagerState.reverse,
      searchQuery: this.taskManagerState.searchQuery,
      limit: 40,
    });
    updateTaskManagerTable(
      this.taskManagerTable,
      this.taskManagerRows,
      this.taskManagerState,
    );
    updateTaskManagerHeader(
      this.taskManagerHeader!,
      getProcessCount(),
      this.taskManagerState.searchQuery || undefined,
    );
  }

  private showDiskIo(): void {
    this.diskTable = createDiskTable(this.grid);
    setFooterContent(this.footer, FOOTER_DISK_IO);
    this.startMetricsLoop((metrics) => {
      if (this.diskTable) {
        updateDiskTable(this.diskTable, metrics.disks);
      }
    });
  }

  private showSpeedTest(): void {
    this.speedTestBox = createSpeedTestView(this.grid);
    setFooterContent(this.footer, FOOTER_SPEED_TEST);
  }

  private async runSpeedTest(): Promise<void> {
    if (!this.speedTestBox || this.speedTestRunning) return;
    this.speedTestRunning = true;

    const onProgress = (state: SpeedTestState) => {
      if (this.speedTestBox) {
        updateSpeedTestView(this.speedTestBox, state);
        this.screen.render();
      }
    };

    await runSpeedTest(onProgress);
    this.speedTestRunning = false;
  }

  private showSystemInfo(): void {
    createSystemInfoBox(this.grid, this.systemInfo);
    setFooterContent(this.footer, FOOTER_SYSTEM_INFO);
  }

  private startMetricsLoop(onTick: (metrics: LiveMetrics) => void): void {
    this.stopMetricsLoop();

    const tick = () => {
      const metrics = this.sampler.sample();
      this.latestMetrics = metrics;
      onTick(metrics);
    };

    tick();
    this.metricsLoop = setInterval(tick, 1000);
  }

  private stopMetricsLoop(): void {
    if (this.metricsLoop) {
      clearInterval(this.metricsLoop);
      this.metricsLoop = null;
    }
  }

  private startRenderLoop(): void {
    this.renderLoop = setInterval(() => {
      this.screen.render();
    }, RENDER_INTERVAL_MS);

    this.screen.on("resize", () => {
      const newSize = getValidTerminalSize();
      this.screen.width = newSize.width;
      this.screen.height = newSize.height;
      this.screen.render();
    });
  }

  private cleanup(): void {
    this.stopMetricsLoop();
    if (this.renderLoop) clearInterval(this.renderLoop);
    this.sampler.dispose();
  }

  render(): void {
    this.screen.render();
  }
}

export async function createApp(): Promise<ViewRouter> {
  const systemInfo = await getSystemInfo();
  const sampler = createMetricsSampler();
  return new ViewRouter(systemInfo, sampler);
}
