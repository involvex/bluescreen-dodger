# Agent Instructions for bluescreen-dodger

**Project:** bluescreen-dodger - Windows TUI combining winfetch and gtop with detailed disk metrics  
**Runtime:** Bun v1.x (Windows-exclusive)  
**Last Updated:** 2026-07-11

---

## Table of Contents

1. [Useful Commands](#useful-commands)
2. [Technologies](#technologies)
3. [Project Structure](#project-structure)
4. [Architecture](#architecture)
5. [Code Style Guidelines](#code-style-guidelines)
6. [PowerShell Integration](#powershell-integration)
7. [TUI Development Guidelines](#tui-development-guidelines)
8. [Error Handling](#error-handling)
9. [Performance Considerations](#performance-considerations)
10. [Testing](#testing)

---

## Useful Commands

### Running the Application

```bash
# Start the TUI
bun run start

# Development mode with auto-reload
bun run dev
```

### Project Management

```bash
# Install dependencies
bun install

# Add a new dependency
bun add <package>

# Add a dev dependency
bun add -d <package>
```

### Type Checking

```bash
# Type-check the project (via tsconfig)
# Uses bun's built-in TypeScript support - no separate command needed
```

### PowerShell Script Testing

```powershell
# Run system info script
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/get-system-info.ps1

# Run metrics script (Ctrl+C to stop)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/get-metrics.ps1
```

### Build Commands

```bash
# Bundle for production (future)
bun build src/index.ts --outdir=dist --target=bun

# Compile to standalone exe (future)
bun build src/index.ts --compile --outfile=bluescreen-dodger.exe
```

---

## Technologies

### Core Stack

| Technology | Version | Purpose |
|------------|---------|---------|
| **Bun** | 1.x | Runtime, package manager, bundler |
| **TypeScript** | ES2022 | Type-safe JavaScript superset |
| **blessed** | 0.1.81 | Terminal UI framework |
| **blessed-contrib** | 4.0.0 | Chart/grid extensions for blessed |
| **PowerShell** | 5.1+ | System metrics collection |

### Build Configuration

- **Module System:** ES2022 (both TypeScript and Bun)
- **Module Resolution:** `bundler` ( Bun's native resolution)
- **Strict Mode:** Enabled (strict TypeScript checking)

### Key Type Definitions

- `bun-types` - Bun runtime types
- `@types/blessed` - Blessed library types

---

## Project Structure

```
bluescreen-dodger/
├── src/
│   ├── index.ts              # Main entry point, TUI initialization
│   ├── parsers/
│   │   └── metrics-parser.ts # Streaming JSON parser for PowerShell output
│   ├── services/
│   │   └── powershell-runner.ts # Bun.spawn wrappers for PowerShell
│   ├── types/
│   │   └── index.ts          # TypeScript interfaces
│   └── ui/
│       ├── system-info-panel.ts  # Left panel (winfetch-style static info)
│       ├── charts-panel.ts       # Top-right (CPU/RAM line charts)
│       └── disk-table-panel.ts   # Bottom panel (disk I/O table)
├── scripts/
│   ├── get-system-info.ps1   # Static system info (one-shot)
│   └── get-metrics.ps1       # Live metrics stream (infinite loop)
├── package.json
├── tsconfig.json
└── Plan.md                    # Architecture and implementation plan
```

### Directory Responsibilities

| Directory | Purpose |
|-----------|---------|
| `src/` | TypeScript source code |
| `src/parsers/` | Data parsing and transformation |
| `src/services/` | External service integration (PowerShell) |
| `src/types/` | TypeScript type definitions |
| `src/ui/` | TUI panel components |
| `scripts/` | PowerShell scripts for data collection |

---

## Architecture

### Data Flow

```
┌──────────────────────────────────────────────────────────────┐
│                        Main Loop (index.ts)                  │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌─────────────────┐    ┌─────────────────┐                 │
│  │  get-system-    │    │  get-metrics    │                 │
│  │  info.ps1       │    │  .ps1           │                 │
│  │  (one-shot)     │    │  (streaming)    │                 │
│  └────────┬────────┘    └────────┬────────┘                 │
│           │                      │                           │
│           ▼                      ▼                           │
│  ┌──────────────────────────────────────────────┐          │
│  │         PowerShell Runner Service             │          │
│  │         (Bun.spawn + stdout streaming)       │          │
│  └─────────────────────┬────────────────────────┘          │
│                        │                                    │
│                        ▼                                    │
│  ┌──────────────────────────────────────────────┐          │
│  │           Metrics Parser                      │          │
│  │           (JSON line accumulation)            │          │
│  └─────────────────────┬────────────────────────┘          │
│                        │                                    │
│                        ▼                                    │
│  ┌──────────────────────────────────────────────┐          │
│  │           Blessed TUI                         │          │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────────┐    │          │
│  │  │ System  │ │ Charts  │ │ Disk Table   │    │          │
│  │  │ Info    │ │ (CPU/   │ │             │    │          │
│  │  │ Panel   │ │  RAM)   │ │             │    │          │
│  │  └─────────┘ └─────────┘ └─────────────┘    │          │
│  └──────────────────────────────────────────────┘          │
└──────────────────────────────────────────────────────────────┘
```

### Panel Layout (12x12 Grid)

```
┌────────────────────┬────────────────────────────┐
│                    │                            │
│   System Info      │      CPU Chart              │
│   (winfetch)       │                            │
│   (rows 0-8,       │      RAM Chart             │
│    cols 0-4)        │      (rows 0-8,           │
│                    │       cols 4-12)           │
├────────────────────┴────────────────────────────┤
│                                                │
│         Disk I/O Table (Task Manager style)    │
│         (rows 8-12, cols 0-12)                 │
│                                                │
└────────────────────────────────────────────────┘
```

---

## Code Style Guidelines

### TypeScript Style

1. **Strict TypeScript** - Always use explicit types; avoid `any`
2. **Interface over Type Alias** for object shapes (more extensible)
3. **Named exports** - Use named exports for all public APIs
4. **JSDoc comments** - Document public functions with JSDoc

### Naming Conventions

| Element | Convention | Example |
|---------|------------|---------|
| Files | kebab-case | `powershell-runner.ts` |
| Types/Interfaces | PascalCase | `SystemInfo`, `LiveMetrics` |
| Functions | camelCase | `spawnPowerShellStream` |
| Constants | UPPER_SNAKE | `MAX_DATA_POINTS` |
| Private members | prefix with `_` | `_buffer` |

### File Organization

```typescript
// File template
// 1. Module docstring
// 2. Imports (external, then internal)
// 3. Types/Interfaces
// 4. Functions/Classes
// 5. Exports

// Example:
import blessed from "blessed";
import type { SystemInfo } from "../types/index.ts";

export interface SystemInfoPanelOptions {
  // ...
}

export function createSystemInfoPanel(...) {
  // ...
}
```

### Imports

- Use `import type` for type-only imports
- Use full relative paths (e.g., `../types/index.ts`)
- Import order: external packages → internal modules → types

---

## PowerShell Integration

### Script Requirements

1. **Always include** `$ErrorActionPreference = "SilentlyContinue"` for graceful failure
2. **Output format:** JSON via `ConvertTo-Json -Compress`
3. **Streaming scripts:** Output one JSON object per line, sleep between iterations
4. **One-shot scripts:** Output single JSON object and exit

### Script Patterns

**One-shot (get-system-info.ps1):**
```powershell
$result = @{ ... }
$result | ConvertTo-Json -Compress
```

**Streaming (get-metrics.ps1):**
```powershell
while ($true) {
    $output = @{ ... }
    $output | ConvertTo-Json -Compress
    Start-Sleep -Seconds 1
}
```

### Bun PowerShell Runner Patterns

**Async Iterator (for streaming):**
```typescript
export async function* spawnPowerShellStream(
  script: string,
  args: string[] = [],
): AsyncGenerator<string, void, unknown> {
  const proc = spawn({
    cmd: ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", fullPath],
    stdout: "pipe",
    stderr: "pipe",
  });
  // ... yield chunks
}
```

**Promise-based (for one-shot):**
```typescript
export async function runPowerShellOnce(script: string): Promise<string> {
  const proc = spawn({ /* ... */ });
  const output = await new Response(proc.stdout).text();
  return output.trim();
}
```

### PowerShell Path Resolution

```typescript
import { resolve } from "path";
import { import } from "bun";

const SCRIPTS_DIR = resolve(import.meta.dir, "../../scripts");
```

---

## TUI Development Guidelines

### Blessed Components

**Screen Initialization:**
```typescript
const screen = blessed.screen({
  smartCSR: true,
  autoPadding: true,
  title: "bluescreen-dodger",
  fullUnicode: true,
});
```

**Grid Layout:**
```typescript
const grid = new contrib.grid({
  rows: 12,
  cols: 12,
  screen,
});

// Reference panels by grid position
const panel = grid.set(row, col, rowSpan, colSpan, widget, opts);
```

**Dark Mode Style:**
```typescript
screen.style = {
  bg: "black",
  fg: "green",
};
```

### Color Scheme

| Element | Color |
|---------|-------|
| Background | `black` |
| Primary text | `green` |
| Labels/Headers | `cyan` |
| Borders | `cyan` |
| Warnings | `yellow` |
| Errors/High usage | `red` |

### Tagged String Formatting

```typescript
// Bold + colored text
"{bold}{cyan-fg}Label{/cyan-fg} {green-fg}value{/green-fg}{/bold}"

// Available tags: {bold}, {italic}, {underline}
// Colors: black, red, green, yellow, blue, magenta, cyan, white
// Variants: -fg (foreground), -bg (background)
```

### Panel Creation Pattern

```typescript
export function createPanel(
  screen: blessed.Widgets.Screen,
  options: PanelOptions,
): blessed.Widgets.BoxElement {
  const panel = blessed.box({
    parent: screen,
    ...options,
    border: { type: "line", fg: "cyan" },
    style: {
      fg: "green",
      bg: "black",
      border: { fg: "cyan" },
    },
    tags: true,
  });
  return panel;
}
```

### Render Loop

```typescript
// Throttled render for performance
setInterval(() => {
  screen.render();
}, 500);

// Or render after data updates (throttle as needed)
if (metricsCount % 1 === 0) {
  screen.render();
}
```

---

## Error Handling

### Process Error Handlers

```typescript
// Uncaught exceptions
process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
  process.exit(1);
});

// Unhandled promise rejections
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
  process.exit(1);
});
```

### PowerShell Error Handling

```typescript
const exitCode = await proc.exited;
if (exitCode !== 0) {
  const error = await new Response(proc.stderr).text();
  throw new Error(`PowerShell script failed: ${error}`);
}
```

### Metrics Stream Error Handling

```typescript
(async () => {
  try {
    for await (const chunk of metricsStream) {
      // process chunk
    }
  } catch (err) {
    console.error("Metrics stream error:", err);
    process.exit(1);
  }
})();
```

---

## Performance Considerations

### Data Buffer Management

- **Chart data:** Maintain rolling buffer of max 50 points
- **JSON parsing:** Accumulates chunks, parses complete lines only
- **Render throttling:** Screen.render() called every 500ms, not on every metric

### Memory Management

```typescript
// Trim data arrays when they exceed max size
if (cpuData.length > MAX_DATA_POINTS) cpuData.shift();
```

### Stream Processing

```typescript
// Use async generators for streaming data
export async function* spawnPowerShellStream(...) {
  // yields chunks as they arrive
}

// Metrics parser handles partial lines
*parse(chunk: string): Generator<LiveMetrics> {
  this.buffer += chunk;
  const lines = this.buffer.split("\n");
  // yield complete lines, keep partial in buffer
}
```

---

## Testing

### Manual Testing

1. **Run the application:**
   ```bash
   bun run start
   ```

2. **Verify startup:**
   - System info panel shows correct hostname, OS, CPU
   - Charts start updating with live data
   - Disk table populates with available drives

3. **Test keyboard shortcuts:**
   - `C-c`, `q`, `escape` - Should exit cleanly

### PowerShell Script Testing

1. **Static info script:**
   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/get-system-info.ps1
   ```
   Should output valid JSON with system information.

2. **Metrics script:**
   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/get-metrics.ps1
   ```
   Should output JSON lines every second. Press `Ctrl+C` to stop.

### Edge Cases

- **No admin rights:** Scripts should fail gracefully (ErrorActionPreference = SilentlyContinue)
- **Missing metrics:** UI should handle undefined/null disk metrics
- **PowerShell unavailable:** Clear error message before crash

---

## Common Issues and Solutions

### PowerShell Execution Policy

If scripts fail to run:
```powershell
# Check current policy
Get-ExecutionPolicy

# Scripts are run with -ExecutionPolicy Bypass flag
# Should work without changing system policy
```

### Unicode Characters

- `fullUnicode: true` enabled in screen options
- Use standard ASCII for maximum compatibility
- Terminal must support Unicode rendering

### Large Output Buffers

If data appears delayed:
- Check `screen.render()` is being called
- Verify `MAX_DATA_POINTS` isn't too large
- Ensure PowerShell Start-Sleep is 1 second

---

## Future Considerations

### Potential Enhancements

- Build standalone .exe with `bun build --compile`
- Additional metrics (network I/O, process list)
- Configurable refresh rates
- Multiple theme support
- Mouse interaction support