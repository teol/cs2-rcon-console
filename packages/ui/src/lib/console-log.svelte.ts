export type LineType = "system" | "info" | "cmd" | "response" | "error" | "log";

export interface ConsoleLine {
  id: number;
  text: string;
  type: LineType;
  timestamp: number;
}

export const MAX_CONSOLE_LINES = 1000;

/** Format a timestamp (Date.now() value) as HH:MM:SS. */
export function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

/** Lines shown in the console, limited to the most recent ones. */
export class ConsoleLog {
  lines = $state.raw<ConsoleLine[]>([]);
  #nextId = 0;

  add(text: string, type: LineType = "system"): void {
    const line = { id: this.#nextId++, text, type, timestamp: Date.now() };
    this.lines = [...this.lines, line].slice(-MAX_CONSOLE_LINES);
  }

  clear(): void {
    this.lines = [];
    this.add("Console cleared.");
  }
}
