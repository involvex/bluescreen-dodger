// parsers/metrics-parser.ts
// Parses streaming JSON output from get-metrics.ps1

import type { LiveMetrics } from "../types/index";

/**
 * Accumulates JSON chunks and yields complete parsed objects.
 * Handles partial JSON lines that may arrive in multiple chunks.
 */
export class MetricsParser {
  private buffer: string = "";

  /**
   * Feed a chunk of text from stdout and yield any complete JSON objects.
   */
  *parse(chunk: string): Generator<LiveMetrics, void, unknown> {
    this.buffer += chunk;

    // Split by newlines to handle multiple JSON objects
    const lines = this.buffer.split("\n");

    // Keep the last partial line in the buffer
    for (let i = 0; i < lines.length - 1; i++) {
      const line = lines[i].trim();
      if (line) {
        try {
          yield JSON.parse(line) as LiveMetrics;
        } catch {
          // Skip malformed JSON (might be partial)
        }
      }
    }

    this.buffer = lines[lines.length - 1] || "";
  }

  reset(): void {
    this.buffer = "";
  }
}

/**
 * Format bytes per second to human-readable string.
 */
export function formatBytesPerSec(bytes: number): string {
  if (bytes >= 1_000_000_000) {
    return `${(bytes / 1_000_000_000).toFixed(1)} GB/s`;
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(1)} MB/s`;
  }
  if (bytes >= 1_000) {
    return `${(bytes / 1_000).toFixed(1)} KB/s`;
  }
  return `${bytes.toFixed(0)} B/s`;
}

/**
 * Format milliseconds to readable string.
 */
export function formatMs(ms: number): string {
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(1)} s`;
  }
  return `${ms.toFixed(1)} ms`;
}
