// index.ts
// Main entry point for bluescreen-dodger TUI

import { createApp } from "./ui/view-router.ts";

async function runWithoutUI(): Promise<void> {
  /* eslint-disable no-console -- intentional headless diagnostics */
  console.log("No TTY detected - running in headless mode...\n");

  const { getSystemInfo, createMetricsSampler } =
    await import("./services/sysmon-service.ts");

  console.log("Fetching system info...");
  const systemInfo = await getSystemInfo();
  console.log(JSON.stringify(systemInfo, null, 2));

  console.log("\nFetching live metrics (3 samples)...");
  const sampler = createMetricsSampler();
  for (let i = 0; i < 3; i++) {
    const m = sampler.sample();
    console.log(
      `CPU: ${m.cpu}% RAM: ${m.ram.used}/${m.ram.total} GB Disks: ${m.disks.length}`,
    );
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log("\nHeadless mode complete. Run in a real terminal for full TUI.");
  sampler.dispose();
  /* eslint-enable no-console */
}

async function main(): Promise<void> {
  if (!process.stdout.isTTY) {
    await runWithoutUI();
    return;
  }

  try {
    const app = await createApp();
    app.render();
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes("TTY") || err.message.includes("screen"))
    ) {
      console.error("Cannot initialize TUI:", err.message);
      await runWithoutUI();
      return;
    }
    console.error("Fatal error:", err);
    process.exit(1);
  }
}

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
  process.exit(1);
});

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
