# @involvex/bluescreen-dodger

Windows terminal dashboard that combines **winfetch**-style static system info, a **gtop**-like live dashboard, Task Manager, disk I/O metrics, and an inline OOKLA speed test — all in one TUI.

Built with [Bun](https://bun.sh) and [blessed](https://github.com/chjj/blessed). Metrics are collected via [`@bun-win32/sysmon`](https://www.npmjs.com/package/@bun-win32/sysmon) (native Windows PDH counters).

## Requirements

- **Windows 10/11**
- **[Bun](https://bun.sh) 1.x**
- A real terminal with TTY support (Windows Terminal recommended)

## Install

From the repository:

```bash
git clone https://github.com/involvex/bluescreen-dodger.git
cd bluescreen-dodger
bun install
```

Global CLI (after publish or `bun link`):

```bash
bun add -g @involvex/bluescreen-dodger
bluescreen-dodger
```

## Usage

```bash
# Run locally
bun run start

# Or via bin after link/install
bluescreen-dodger
```

The app opens on the **Dashboard** view. Press **`m`** or **`Esc`** to open the menu, or use **`1`–`5`** to jump directly to a view.

### Views

| Key | View | Description |
|-----|------|-------------|
| `1` | Dashboard | CPU history, per-core usage, memory donuts, network, compact process list |
| `2` | Task Manager | Sortable process table with kill, search, and open ports |
| `3` | Disk I/O | Per-drive read/write throughput (Task Manager style) |
| `4` | Speed Test | Inline OOKLA speed test with live progress |
| `5` | System Info | Static winfetch-style host, OS, CPU, and memory details |

### Global hotkeys

| Key | Action |
|-----|--------|
| `m` / `Esc` | Open menu / return from menu |
| `1`–`5` | Switch view |
| `q` / `Ctrl+C` | Quit |

### Dashboard toggles

| Key | Panel |
|-----|-------|
| `a` | CPU |
| `b` | RAM |
| `c` | Network |
| `d` | Disk |
| `e` | Processes |

### Task Manager

| Key | Action |
|-----|--------|
| `k` | Kill selected process |
| `/` | Search/filter processes |
| `C` / `M` / `N` / `P` | Sort by CPU / memory / name / PID |

### Speed test

| Key | Action |
|-----|--------|
| `r` | Run speed test |

On first run, the speed test downloads the OOKLA CLI to `.cache/speedtest/` (gitignored). Subsequent runs reuse the cached binary.

## Development

```bash
bun install
bun run dev          # start TUI
bun run typecheck    # TypeScript check
bun run lint         # ESLint
bun run lint:fix     # ESLint with auto-fix
bun run format       # Prettier write
bun run format:check # Prettier check only
bun run check        # typecheck + lint + format:check
```

## Headless mode

If no TTY is detected (CI, piped stdout), the app prints JSON system info and a few metric samples instead of launching the TUI.

## License

MIT © [involvex](https://github.com/involvex)
