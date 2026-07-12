// ui/speed-test-view.ts
// Inline speed test panel

import blessed from "blessed";
import type contrib from "blessed-contrib";
import type { SpeedTestState } from "../types/index.ts";
import { SPEED_TEST_UNIT } from "../services/speed-test-service.ts";

const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
let spinnerIndex = 0;

function spinnerChar(active: boolean): string {
  if (!active) return "  ";
  spinnerIndex = (spinnerIndex + 1) % SPINNER.length;
  return SPINNER[spinnerIndex]!;
}

export function createSpeedTestView(grid: contrib.grid): blessed.Widgets.BoxElement {
  return grid.set(0, 0, 11, 12, blessed.box, {
    label: " {bold}{cyan-fg}Speed Test{/cyan-fg} ",
    border: { type: "line", fg: "cyan" },
    style: {
      fg: "green",
      bg: "black",
      border: { fg: "cyan" },
    },
    tags: true,
    content: formatSpeedTestContent({
      phase: "idle",
      ping: "-",
      download: "-",
      upload: "-",
    }),
  }) as blessed.Widgets.BoxElement;
}

export function formatSpeedTestContent(state: SpeedTestState): string {
  if (state.phase === "error") {
    return [
      "",
      "  {red-fg}Speed test failed:{/red-fg}",
      "  {red-fg}" + (state.error ?? "Unknown error") + "{/red-fg}",
      "",
      "  {cyan-fg}[r]{/cyan-fg} Retry",
    ].join("\n");
  }

  if (state.phase === "idle") {
    return [
      "",
      "  {cyan-fg}Press [r] to start speed test{/cyan-fg}",
      "",
      "  Tests ping, download, and upload via speedtest.net",
    ].join("\n");
  }

  const pingActive = state.phase === "ping";
  const dlActive = state.phase === "download";
  const ulActive = state.phase === "upload";

  const pingVal =
    state.ping !== "" ? `{cyan-fg}${state.ping}{/cyan-fg}{green-fg} ms{/green-fg}` : "";
  const dlVal =
    state.download !== ""
      ? `{yellow-fg}${state.download}{/yellow-fg} {green-fg}${SPEED_TEST_UNIT}{/green-fg}`
      : "";
  const ulVal =
    state.upload !== ""
      ? `{yellow-fg}${state.upload}{/yellow-fg} {green-fg}${SPEED_TEST_UNIT}{/green-fg}`
      : "";

  const lines = [
    "",
    `      Ping ${spinnerChar(pingActive)} ${pingVal}`,
    `  Download ${spinnerChar(dlActive)} ${dlVal}`,
    `    Upload ${spinnerChar(ulActive)} ${ulVal}`,
  ];

  if (state.phase === "done") {
    lines.push("", "  {green-fg}Complete! [r] to run again{/green-fg}");
  }

  return lines.join("\n");
}

export function updateSpeedTestView(
  box: blessed.Widgets.BoxElement,
  state: SpeedTestState,
): void {
  box.setContent(formatSpeedTestContent(state));
}
