import type { ClientMessage, PlayerInfo, ServerInfo, ServerMessage } from "@cs2-rcon/shared";
import { fetchSession } from "./auth";
import { ConsoleLog } from "./console-log.svelte";
import { InactivityTimer } from "./inactivity.svelte";
import { storage } from "./storage";

const MAX_HISTORY_POINTS = 30;
const MAX_SAVED_SERVERS = 10;
const MAX_SAVED_COMMANDS = 50;
const MIN_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 30_000;

/**
 * State of the console: the WebSocket to our backend, and the RCON session it
 * relays to a game server. `connected` refers to the game server.
 */
export class RconSession {
  connected = $state(false);
  logStreaming = $state(false);
  status = $state.raw<Partial<ServerInfo> | null>(null);
  players = $state.raw<PlayerInfo[]>([]);
  fpsHistory = $state.raw<number[]>([]);
  playerCountHistory = $state.raw<number[]>([]);
  refreshInterval = $state(storage.refreshInterval);
  servers = $state.raw(storage.servers);
  /** Most recent first. */
  commandHistory = $state.raw<string[]>([]);

  readonly console = new ConsoleLog();
  readonly inactivity = new InactivityTimer(() => {
    this.console.add("Session auto-disconnected due to inactivity.", "info");
    this.disconnect();
  });

  #onSessionExpired: () => void;
  #socket: WebSocket | null = null;
  #reconnectDelay = MIN_RECONNECT_DELAY_MS;
  #reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  #refreshTimer: ReturnType<typeof setInterval> | undefined;

  /** @param onSessionExpired Called when the server no longer accepts our login. */
  constructor(onSessionExpired: () => void) {
    this.#onSessionExpired = onSessionExpired;
    this.console.add(`CS2 Web RCON Console v${__APP_VERSION__}`);
    this.console.add("Enter server details and connect to begin.");
  }

  /** Connect to the backend, and reconnect whenever the connection is lost. */
  open(): void {
    const { protocol, host } = window.location;
    const socket = new WebSocket(`${protocol === "https:" ? "wss:" : "ws:"}//${host}/ws`);
    this.#socket = socket;

    socket.onopen = () => {
      this.#reconnectDelay = MIN_RECONNECT_DELAY_MS;
      this.console.add("WebSocket connected to backend.");
    };

    socket.onmessage = ({ data }) => {
      let message: ServerMessage;
      try {
        message = JSON.parse(data);
      } catch {
        this.console.add("Received malformed message from server.", "error");
        return;
      }
      this.#handleMessage(message);
    };

    socket.onclose = () => {
      if (this.#socket !== socket) return;
      this.#endSession();
      const seconds = this.#reconnectDelay / 1000;
      this.console.add(`WebSocket connection lost. Reconnecting in ${seconds}s...`, "error");
      this.#reconnectTimer = setTimeout(() => this.#reconnect(socket), this.#reconnectDelay);
      this.#reconnectDelay = Math.min(this.#reconnectDelay * 2, MAX_RECONNECT_DELAY_MS);
    };
  }

  close(): void {
    const socket = this.#socket;
    this.#socket = null;
    clearTimeout(this.#reconnectTimer);
    this.#endSession();
    socket?.close();
  }

  connect(host: string, port: string, password: string): void {
    if (!host) return this.console.add("Please enter a server host/IP.", "error");
    if (!password) return this.console.add("Please enter the RCON password.", "error");

    this.console.add(`Connecting to ${host}:${port}...`);
    if (!this.#send({ type: "connect", host, port, password })) return;

    const key = `${host}:${port}`;
    this.#saveServers([
      { key, host, port, date: Date.now() },
      ...this.servers.filter((server) => server.key !== key),
    ]);
  }

  disconnect(): void {
    this.#send({ type: "disconnect" });
  }

  execute(command: string): void {
    if (!this.connected) return this.console.add("Not connected.", "error");
    if (!this.#send({ type: "command", command })) return;
    this.commandHistory = [command, ...this.commandHistory].slice(0, MAX_SAVED_COMMANDS);
    this.inactivity.start();
  }

  removeServer(key: string): void {
    this.#saveServers(this.servers.filter((server) => server.key !== key));
  }

  refresh = (): void => {
    if (this.connected) this.#send({ type: "request_status" });
  };

  setRefreshInterval(seconds: number): void {
    this.refreshInterval = seconds;
    storage.refreshInterval = seconds;
    if (this.connected) this.#scheduleRefresh();
  }

  toggleLogStreaming(): void {
    const enable = !this.logStreaming;
    if (this.#send({ type: enable ? "enable_logs" : "disable_logs" })) {
      storage.logStreaming = enable;
    }
  }

  #send(message: ClientMessage): boolean {
    if (this.#socket?.readyState !== WebSocket.OPEN) {
      this.console.add("Not connected to the backend.", "error");
      return false;
    }
    this.#socket.send(JSON.stringify(message));
    return true;
  }

  /** A refused WebSocket gives no reason, so check our login before retrying. */
  async #reconnect(previous: WebSocket): Promise<void> {
    const login = await fetchSession().catch(() => null);
    if (this.#socket !== previous) return;
    if (login && !login.authenticated) this.#onSessionExpired();
    else this.open();
  }

  #handleMessage(message: ServerMessage): void {
    switch (message.type) {
      case "connected":
        this.connected = true;
        this.console.add(message.message, "info");
        this.inactivity.start();
        this.#scheduleRefresh();
        // DISABLED(live-logs)
        // if (storage.logStreaming) this.#send({ type: "enable_logs" });
        break;
      case "disconnected":
        this.#endSession();
        this.console.add("Disconnected from server.", "info");
        break;
      case "response":
        this.console.add(message.command, "cmd");
        if (message.body.trim()) this.console.add(message.body, "response");
        break;
      case "error":
        this.console.add(message.message, "error");
        break;
      case "server_status": {
        const { fps, players } = message.server;
        this.status = message.server;
        if (fps !== undefined) this.fpsHistory = appendPoint(this.fpsHistory, fps);
        if (players !== undefined) {
          this.playerCountHistory = appendPoint(this.playerCountHistory, players);
        }
        break;
      }
      case "player_list":
        this.players = message.players;
        break;
      case "log_event":
        this.console.add(message.event.message, "log");
        break;
      case "log_streaming":
        this.logStreaming = message.enabled;
        this.console.add(message.message, "info");
        break;
    }
  }

  /** Forget everything tied to the game server. */
  #endSession(): void {
    clearInterval(this.#refreshTimer);
    this.inactivity.stop();
    this.connected = false;
    this.logStreaming = false;
    this.status = null;
    this.players = [];
    this.fpsHistory = [];
    this.playerCountHistory = [];
  }

  #scheduleRefresh(): void {
    clearInterval(this.#refreshTimer);
    if (this.refreshInterval <= 0) return;
    this.refresh();
    this.#refreshTimer = setInterval(this.refresh, this.refreshInterval * 1000);
  }

  #saveServers(servers: typeof this.servers): void {
    this.servers = servers.slice(0, MAX_SAVED_SERVERS);
    storage.servers = this.servers;
  }
}

function appendPoint(history: number[], value: number): number[] {
  return [...history, value].slice(-MAX_HISTORY_POINTS);
}
