import type { LibraryCommand } from "./commands";

export interface SavedServer {
  key: string;
  host: string;
  port: string;
  /** Last time we connected, as a Date.now() value. */
  date: number;
  /** Hostname and map the server reported last time. */
  name?: string;
  map?: string;
}

/** A command the user added to the library. */
export type CustomCommand = Omit<LibraryCommand, "group">;

const SERVERS_KEY = "rcon_history";
const REFRESH_INTERVAL_KEY = "rcon_auto_refresh";
const SHOW_TIMESTAMPS_KEY = "rcon_show_timestamps";
const LOG_STREAMING_KEY = "rcon_log_streaming";
const PINNED_COMMANDS_KEY = "rcon_pinned_commands";
const CUSTOM_COMMANDS_KEY = "rcon_custom_commands";
const COLLAPSED_GROUPS_KEY = "rcon_collapsed_groups";

const DEFAULT_REFRESH_INTERVAL = 5;
const DEFAULT_PINNED_COMMANDS = [
  "match:pause",
  "match:unpause",
  "match:restart",
  "match:warmup-end",
];
const DEFAULT_COLLAPSED_GROUPS = ["match", "bots", "server"];

function readArray<T>(key: string, fallback: T[]): T[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

/** User preferences, server history and custom commands, kept in the browser. */
export const storage = {
  get servers(): SavedServer[] {
    return readArray(SERVERS_KEY, []);
  },
  set servers(servers: SavedServer[]) {
    localStorage.setItem(SERVERS_KEY, JSON.stringify(servers));
  },

  /** Status refresh interval in seconds, 0 when disabled. */
  get refreshInterval(): number {
    const value = parseInt(localStorage.getItem(REFRESH_INTERVAL_KEY) ?? "", 10);
    return value >= 0 ? value : DEFAULT_REFRESH_INTERVAL;
  },
  set refreshInterval(seconds: number) {
    localStorage.setItem(REFRESH_INTERVAL_KEY, String(seconds));
  },

  get showTimestamps(): boolean {
    return localStorage.getItem(SHOW_TIMESTAMPS_KEY) === "true";
  },
  set showTimestamps(value: boolean) {
    localStorage.setItem(SHOW_TIMESTAMPS_KEY, String(value));
  },

  get logStreaming(): boolean {
    return localStorage.getItem(LOG_STREAMING_KEY) === "true";
  },
  set logStreaming(value: boolean) {
    localStorage.setItem(LOG_STREAMING_KEY, String(value));
  },

  /** Ids of the commands shown first in the library. */
  get pinnedCommands(): string[] {
    return readArray(PINNED_COMMANDS_KEY, DEFAULT_PINNED_COMMANDS);
  },
  set pinnedCommands(ids: string[]) {
    localStorage.setItem(PINNED_COMMANDS_KEY, JSON.stringify(ids));
  },

  get customCommands(): CustomCommand[] {
    return readArray(CUSTOM_COMMANDS_KEY, []);
  },
  set customCommands(commands: CustomCommand[]) {
    localStorage.setItem(CUSTOM_COMMANDS_KEY, JSON.stringify(commands));
  },

  /** Ids of the library groups the user folded. */
  get collapsedGroups(): string[] {
    return readArray(COLLAPSED_GROUPS_KEY, DEFAULT_COLLAPSED_GROUPS);
  },
  set collapsedGroups(ids: string[]) {
    localStorage.setItem(COLLAPSED_GROUPS_KEY, JSON.stringify(ids));
  },
};
