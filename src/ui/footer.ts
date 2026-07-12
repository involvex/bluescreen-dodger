// ui/footer.ts
// Shared footer hotkey bar

import blessed from "blessed";

export function createFooter(
  screen: blessed.Widgets.Screen,
  content: string,
): blessed.Widgets.BoxElement {
  return blessed.box({
    parent: screen,
    bottom: 0,
    left: 0,
    width: "100%",
    height: 1,
    content,
    style: {
      fg: "white",
      bg: "blue",
    },
    tags: true,
  });
}

export function setFooterContent(
  footer: blessed.Widgets.BoxElement,
  content: string,
): void {
  footer.setContent(content);
}

export const FOOTER_MENU =
  "{bold}Hotkeys:{/bold} [1]Dashboard [2]Task Manager [3]Disk I/O [4]Speed Test [5]System Info [q]Quit";

export const FOOTER_DASHBOARD =
  "{bold}Hotkeys:{/bold} [m]Menu [1]Dash [2]Tasks [3]Disk [4]Speed [5]Info Toggle:[a]CPU [b]RAM [c]Net [d]Disk [e]Procs [q]Quit";

export const FOOTER_TASK_MANAGER =
  "{bold}Hotkeys:{/bold} [m]Menu [1]-[5]Views [k]Kill [/]Search Sort:[C]CPU [M]MEM [N]NAME [P]PID [q]Quit";

export const FOOTER_SPEED_TEST =
  "{bold}Hotkeys:{/bold} [m]Menu [1]-[5]Views [r]Run [q]Quit";

export const FOOTER_DISK_IO = "{bold}Hotkeys:{/bold} [m]Menu [1]-[5]Views [q]Quit";

export const FOOTER_SYSTEM_INFO = "{bold}Hotkeys:{/bold} [m]Menu [1]-[5]Views [q]Quit";
