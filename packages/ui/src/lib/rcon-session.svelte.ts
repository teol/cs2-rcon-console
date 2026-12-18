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
  /** Whether our backend is reachable. */
  backendConnected = $state(false);
  connected = $state(false);
  /** A connection to a game server was asked for and has not answered yet. */
  connecting = $state(false);
  /** Why the last connection attempt failed, until the next one. */
  connectError = $state<string | null>(null);
  /** The game server, as `host:port`. */
  address = $state<string | null>(null);
  logStreaming = $state(false);
  status = $state.raw<Partial<ServerInfo> | null>(null);
  players = $state.raw<PlayerInfo[]>([]);
  /** When the status was last received, as a Date.now() value. */
  statusUpdatedAt = $state<number | null>(null);
  fpsHistory = $state.raw<number[]>([]);
  cpuHistory = $state.raw<number[]>([]);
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
    this.console.add("Choose a server to connect to.");
  }

  /** Connect to the backend, and reconnect whenever the connection is lost. */
  open(): void {
    const { protocol, host } = window.location;
    const socket = new WebSocket(`${protocol === "https:" ? "wss:" : "ws:"}//${host}/ws`);
    this.#socket = socket;

    socket.onopen = () => {
      this.backendConnected = true;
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
      this.backendConnected = false;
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
    if (!host) return this.#failConnection("Enter the address of the server.");
    if (!password) return this.#failConnection("Enter the RCON password.");

    this.console.add(`Connecting to ${host}:${port}...`);
    if (!this.#send({ type: "connect", host, port, password })) {
      this.connectError = "The RCON backend cannot be reached. It reconnects on its own.";
      return;
    }
    this.connecting = true;
    this.connectError = null;

    const key = `${host}:${port}`;
    this.address = key;
    const previous = this.servers.find((server) => server.key === key);
    this.#saveServers([
      { ...previous, key, host, port, date: Date.now() },
      ...this.servers.filter((server) => server.key !== key),
    ]);
  }

  disconnect(): void {
    this.#send({ type: "disconnect" });
  }

  /** Run several commands in order, as a command of the library does. */
  executeAll(commands: string[]): void {
    for (const command of commands) this.execute(command);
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
        this.connecting = false;
        this.connectError = null;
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
        if (this.connecting) this.#failConnection(message.message);
        else this.console.add(message.message, "error");
        break;
      case "server_status": {
        const { fps, cpu, players, hostname, map } = message.server;
        this.status = message.server;
        this.statusUpdatedAt = Date.now();
        if (fps !== undefined) this.fpsHistory = appendPoint(this.fpsHistory, fps);
        if (cpu !== undefined) this.cpuHistory = appendPoint(this.cpuHistory, cpu);
        if (players !== undefined) {
          this.playerCountHistory = appendPoint(this.playerCountHistory, players);
        }
        this.#rememberServerDetails(hostname, map);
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
    this.connecting = false;
    this.logStreaming = false;
    this.status = null;
    this.statusUpdatedAt = null;
    this.players = [];
    this.fpsHistory = [];
    this.cpuHistory = [];
    this.playerCountHistory = [];
  }

  #scheduleRefresh(): void {
    clearInterval(this.#refreshTimer);
    if (this.refreshInterval <= 0) return;
    this.refresh();
    this.#refreshTimer = setInterval(this.refresh, this.refreshInterval * 1000);
  }

  #failConnection(reason: string): void {
    this.connecting = false;
    this.connectError = reason;
    this.console.add(reason, "error");
  }

  /** Lets the list of servers show their name and map before connecting. */
  #rememberServerDetails(name: string | undefined, map: string | undefined): void {
    const saved = this.servers.find((server) => server.key === this.address);
    if (!saved || (!name && !map)) return;
    if (saved.name === (name || saved.name) && saved.map === (map || saved.map)) return;
    this.#saveServers(
      this.servers.map((server) =>
        server === saved
          ? { ...server, name: name || server.name, map: map || server.map }
          : server,
      ),
    );
  }

  #saveServers(servers: typeof this.servers): void {
    this.servers = servers.slice(0, MAX_SAVED_SERVERS);
    storage.servers = this.servers;
  }
}

function appendPoint(history: number[], value: number): number[] {
  return [...history, value].slice(-MAX_HISTORY_POINTS);
}
