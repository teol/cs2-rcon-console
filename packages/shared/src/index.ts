/** Structured server information shared between the backend and frontend. */
export interface ServerInfo {
  hostname: string;
  map: string;
  players: number;
  maxPlayers: number;
  bots: number;
  version: string;
  type: string;
  secure: boolean;
  fps: number;
  cpu: number;
}

/** Structured player information shared between the backend and frontend. */
export interface PlayerInfo {
  userid: number;
  name: string;
  /** Empty when unknown: CS2 does not show it in `status`. */
  steamId: string;
  bot: boolean;
  /** Empty for bots. */
  connected: string;
  ping: number;
  loss: number;
  state: string;
}

/** A parsed game log event received via UDP log streaming. */
export interface LogEvent {
  timestamp: string;
  category: "kill" | "chat" | "connection" | "disconnection" | "round" | "other";
  message: string;
  raw: string;
}

/** JSON messages sent from the browser to the server. */
export type ClientMessage =
  | { type: "connect"; host: string; port: string; password: string }
  | { type: "command"; command: string }
  | { type: "disconnect" | "request_status" | "enable_logs" | "disable_logs" };

/** JSON messages sent from the server to the browser. */
export type ServerMessage =
  | { type: "connected"; message: string }
  | { type: "disconnected" }
  | { type: "response"; command: string; body: string }
  | { type: "error"; message: string }
  | { type: "server_status"; server: Partial<ServerInfo> }
  | { type: "player_list"; players: PlayerInfo[] }
  | { type: "log_event"; event: LogEvent }
  | { type: "log_streaming"; enabled: boolean; message: string };
