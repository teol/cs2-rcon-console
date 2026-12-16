export interface SavedServer {
  key: string;
  host: string;
  port: string;
  date: number;
}

const SERVERS_KEY = "rcon_history";
const REFRESH_INTERVAL_KEY = "rcon_auto_refresh";
const SHOW_TIMESTAMPS_KEY = "rcon_show_timestamps";
const LOG_STREAMING_KEY = "rcon_log_streaming";

const DEFAULT_REFRESH_INTERVAL = 5;

/** User preferences and server history, kept in the browser. */
export const storage = {
  get servers(): SavedServer[] {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(SERVERS_KEY) ?? "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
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
};
