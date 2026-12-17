import path from "node:path";
import { fileURLToPath } from "node:url";
import dns from "node:dns/promises";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import fastifyWebSocket from "@fastify/websocket";
import { RconClient, parseStats, parseStatus, queryA2SInfo } from "@cs2-rcon/core";
import type { LogMessage, LogReceiver } from "@cs2-rcon/core";
import type { ClientMessage, ServerInfo, ServerMessage } from "@cs2-rcon/shared";
import { registerAuth, type AuthOptions } from "./auth.js";
import { loadWebConfig } from "./config.js";

export type { AuthConfig, AuthOptions } from "./auth.js";

const DEFAULT_UI_DIRECTORY = fileURLToPath(new URL("../../ui/dist", import.meta.url));
// DISABLED(live-logs)
// const LOG_PORT = process.env.LOG_PORT ? Number(process.env.LOG_PORT) : 0;

/**
 * Strict IPv4: each octet validated to 0-255.
 * Prevents RCON injection and rejects malformed addresses like 999.0.0.1.
 */
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)(\.(25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)){3}$/;

/**
 * RFC-1123 hostname: each dot-separated label starts and ends with an
 * alphanumeric character and may contain hyphens internally.
 * Rejects leading/trailing hyphens, consecutive dots, and empty labels.
 */
const HOSTNAME_RE =
  /^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*$/;

/**
 * Bracketed IPv6: e.g. [::1] or [2001:db8::1].
 * Brackets are required so the address can be embedded as "[addr]:port"
 * in RCON commands without ambiguity.
 */
const IPV6_BRACKETED_RE = /^\[([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}\]$/;

function isValidLogAddress(addr: string): boolean {
  return IPV4_RE.test(addr) || HOSTNAME_RE.test(addr) || IPV6_BRACKETED_RE.test(addr);
}

const LOG_ADDRESS = (() => {
  const raw = process.env.LOG_ADDRESS || "";
  if (raw && !isValidLogAddress(raw)) {
    // DISABLED(live-logs)
    // console.error(
    //   `[LOG] Invalid LOG_ADDRESS "${raw}" — must be a valid IPv4, hostname, or bracketed IPv6 (e.g. [::1]). Log streaming disabled.`,
    // );
    return "";
  }
  return raw;
})();

/** The interface only loads its own files, and nothing may embed it. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");

/** Maximum size of a WebSocket message sent by the browser. */
const MAX_MESSAGE_SIZE = 64 * 1024;

/** Maximum time spent unregistering the log address before closing a session. */
const LOG_CLEANUP_TIMEOUT_MS = 2_000;

const IPV4_MAPPED_PREFIX = "::ffff:";

/**
 * Strip the IPv4-mapped IPv6 prefix so that `::ffff:192.168.1.1` and
 * `192.168.1.1` compare as equal.
 */
export function normalizeIp(ip: string): string {
  if (ip.startsWith(IPV4_MAPPED_PREFIX)) {
    return ip.slice(IPV4_MAPPED_PREFIX.length);
  }
  return ip;
}

/**
 * Resolve a hostname to its IP addresses so log source matching works
 * regardless of whether the user connected via hostname or IP.
 * Returns a Set of normalized IP strings.
 */
export async function resolveHostIps(host: string): Promise<Set<string>> {
  const ips = new Set<string>();
  // If the host already looks like an IP address, use it directly
  ips.add(normalizeIp(host));
  try {
    // dns.lookup returns the OS-resolved address (respects /etc/hosts)
    const { address } = await dns.lookup(host);
    ips.add(normalizeIp(address));
  } catch {
    // Resolution failed — the raw host value is still in the set
  }
  return ips;
}

const SERVER_TYPE_MAP: Record<string, string> = {
  d: "dedicated",
  l: "listen",
  p: "proxy",
};

const ENV_MAP: Record<string, string> = {
  l: "Linux",
  w: "Windows",
  m: "Mac",
  o: "Mac",
};

const STRING_FIELDS = ["host", "port", "password", "command"] as const;

/** Decode a browser message. Returns `null` if it is not well-formed. */
export function parseClientMessage(raw: string): ClientMessage | null {
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof msg !== "object" || msg === null) return null;

  const fields = msg as Record<string, unknown>;
  if (typeof fields.type !== "string") return null;
  for (const name of STRING_FIELDS) {
    if (fields[name] !== undefined && typeof fields[name] !== "string") return null;
  }
  return fields as unknown as ClientMessage;
}

/** Parse a TCP port. Returns `null` if it is not an integer in 1-65535. */
export function parsePort(value: string): number | null {
  const port = /^\d{1,5}$/.test(value) ? Number(value) : 0;
  return port >= 1 && port <= 65535 ? port : null;
}

export function send(ws: { send: (data: string) => void }, msg: ServerMessage): void {
  ws.send(JSON.stringify(msg));
}

/**
 * Tracks how many WS clients are actively streaming logs from each
 * game server.  The `logaddress_del` RCON command is only sent when
 * the count for a server drops to zero, preventing one client from
 * killing another client's log stream.
 */
export const logRefCounts = new Map<string, number>();

function logRefKey(host: string, port: number): string {
  return `${host}:${port}`;
}

export interface AppOptions extends AuthOptions {
  logReceiver?: LogReceiver;
  /** Built frontend to serve. */
  uiDirectory?: string;
}

/** Create and configure the Fastify app (without starting it). */
export async function buildApp({
  logReceiver,
  uiDirectory = DEFAULT_UI_DIRECTORY,
  ...authOptions
}: AppOptions) {
  // X-Forwarded-* headers are only trusted from a reverse proxy on this machine
  const app = Fastify({ logger: false, trustProxy: "loopback" });

  app.addHook("onRequest", async (_request, reply) => {
    reply.headers({
      "x-frame-options": "DENY",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "content-security-policy": CONTENT_SECURITY_POLICY,
    });
  });

  const { requireSession } = await registerAuth(app, authOptions);

  // Serve the built frontend
  await app.register(fastifyStatic, { root: uiDirectory });

  await app.register(fastifyWebSocket, { options: { maxPayload: MAX_MESSAGE_SIZE } });

  app.get("/ws", { websocket: true, onRequest: requireSession }, (socket) => {
    let rcon: RconClient | null = null;
    let rconHost: string | null = null;
    let rconPort: number | null = null;
    let logListener: ((msg: LogMessage) => void) | null = null;
    let logServerKey: string | null = null;
    /** Bumped whenever log streaming is stopped, to cancel a pending enable. */
    let logRequest = 0;

    /**
     * Remove the current log listener and decrement the ref count.
     * When the last subscriber for a server is removed, sends
     * `logaddress_del` to stop the game server from sending logs.
     *
     * Local state is released synchronously; the returned promise settles once
     * the game server has acknowledged, and never rejects.
     */
    async function stopLogStreaming(client: RconClient | null): Promise<void> {
      logRequest++;
      if (logListener && logReceiver) {
        logReceiver.removeListener("log", logListener);
        logListener = null;
      }
      if (!logServerKey) return;

      const key = logServerKey;
      logServerKey = null;
      const remaining = (logRefCounts.get(key) ?? 1) - 1;
      if (remaining > 0) {
        logRefCounts.set(key, remaining);
        return;
      }

      logRefCounts.delete(key);
      if (client?.isConnected && logReceiver?.listening) {
        try {
          await client.execute(
            `logaddress_del "${LOG_ADDRESS}:${logReceiver.port}"`,
            LOG_CLEANUP_TIMEOUT_MS,
          );
        } catch (err) {
          console.warn(`[LOG] Failed to remove logaddress for ${key}:`, (err as Error).message);
        }
      }
    }

    /**
     * End the current session. New messages see it as closed right away, but
     * the RCON socket stays open until log streaming has been unregistered.
     */
    async function closeSession(): Promise<void> {
      const client = rcon;
      rcon = null;
      rconHost = null;
      rconPort = null;
      await stopLogStreaming(client);
      client?.disconnect();
    }

    console.log("[WS] New client connected");

    socket.on("message", async (raw: Buffer) => {
      const msg = parseClientMessage(raw.toString());
      if (!msg) {
        return send(socket, { type: "error", message: "Invalid message" });
      }

      switch (msg.type) {
        case "connect": {
          const { host, port, password } = msg;

          if (!host || !port || !password) {
            return send(socket, {
              type: "error",
              message: "Missing host, port, or password",
            });
          }

          const portNumber = parsePort(port);
          if (portNumber === null) {
            return send(socket, { type: "error", message: "Invalid port" });
          }

          // Claim the session before awaiting, so that a concurrent "connect"
          // or "disconnect" message supersedes this one.
          const hadSession = rcon?.isConnected ?? false;
          const previousSession = closeSession();
          const client = new RconClient();
          rcon = client;

          client.on("disconnect", () => {
            if (rcon !== client) return;
            void closeSession();
            send(socket, { type: "disconnected" });
          });

          client.on("error", (err: Error) => {
            send(socket, { type: "error", message: err.message });
          });

          if (hadSession) {
            send(socket, { type: "disconnected" });
          }
          await previousSession;
          if (rcon !== client) return;

          try {
            await client.connect(host, portNumber, password);
            rconHost = host;
            rconPort = portNumber;
            send(socket, {
              type: "connected",
              message: `Connected to ${host}:${port}`,
            });
            console.log(`[RCON] Connected to ${host}:${port}`);
          } catch (err) {
            // Superseded or cancelled by the user: nothing to report
            if (rcon !== client) return;
            rcon = null;
            send(socket, {
              type: "error",
              message: `Connection failed: ${(err as Error).message}`,
            });
          }
          break;
        }

        case "command": {
          const { command } = msg;

          if (!rcon || !rcon.isConnected) {
            return send(socket, {
              type: "error",
              message: "Not connected to any server",
            });
          }

          if (!command) {
            return send(socket, {
              type: "error",
              message: "No command provided",
            });
          }

          try {
            const response = await rcon.execute(command.trim());
            send(socket, {
              type: "response",
              command: command.trim(),
              body: response || "(no response)",
            });
            console.log(`[RCON] > ${command.trim()}`);
          } catch (err) {
            send(socket, {
              type: "error",
              message: `Command failed: ${(err as Error).message}`,
            });
          }
          break;
        }

        case "disconnect": {
          void closeSession();
          send(socket, { type: "disconnected" });
          break;
        }

        case "request_status": {
          if (!rcon || !rcon.isConnected) {
            return send(socket, {
              type: "error",
              message: "Not connected to any server",
            });
          }

          const client = rcon;

          try {
            // Run A2S_INFO (UDP), RCON status (for player list), and
            // RCON stats (for FPS/CPU) in parallel.  A2S provides more
            // reliable static info; if it fails we fall back to RCON.
            const [a2sResult, statusResponse, statsResponse] = await Promise.allSettled([
              rconHost ? queryA2SInfo(rconHost, rconPort!, 3000) : Promise.reject("no host"),
              client.execute("status"),
              client.execute("stats"),
            ]);

            // The session ended while waiting: this status is stale
            if (rcon !== client) return;

            // Player list always comes from RCON status
            const statusValue = statusResponse.status === "fulfilled" ? statusResponse.value : "";
            const { server: rconServer, players } = parseStatus(statusValue || "");

            // FPS / CPU from RCON stats
            const statsValue = statsResponse.status === "fulfilled" ? statsResponse.value : "";
            const { fps, cpu } = parseStats(statsValue || "");

            // Prefer A2S for static server info, fall back to RCON status
            let serverInfo: Partial<ServerInfo>;
            if (a2sResult.status === "fulfilled") {
              const a2s = a2sResult.value;
              const serverTypeStr = SERVER_TYPE_MAP[a2s.serverType] ?? a2s.serverType;
              const envStr = ENV_MAP[a2s.environment] ?? a2s.environment;
              serverInfo = {
                hostname: a2s.hostname,
                map: a2s.map,
                players: a2s.players,
                maxPlayers: a2s.maxPlayers,
                bots: a2s.bots,
                version: a2s.version,
                type: `${serverTypeStr} (${envStr})`,
                secure: a2s.vac,
                fps,
                cpu,
              };
            } else {
              serverInfo = { ...rconServer, fps, cpu };
            }

            send(socket, {
              type: "server_status",
              server: serverInfo,
            });

            send(socket, {
              type: "player_list",
              players,
            });
          } catch (err) {
            send(socket, {
              type: "error",
              message: `Status request failed: ${(err as Error).message}`,
            });
          }
          break;
        }

        case "enable_logs": {
          // Remove any pre-existing listener for this client to prevent leaks
          // when the client calls enable_logs multiple times without disabling.
          const stopped = stopLogStreaming(rcon);
          const request = logRequest;
          await stopped;
          if (request !== logRequest) return;

          if (!logReceiver || !logReceiver.listening) {
            return send(socket, {
              type: "log_streaming",
              enabled: false,
              // DISABLED(live-logs)
              // message:
              //   "Log streaming is not configured on this server (set LOG_PORT and LOG_ADDRESS env vars)",
              message: "Live logs are temporarily disabled in this version",
            });
          }

          if (!rcon || !rcon.isConnected || !rconHost || rconPort === null) {
            return send(socket, {
              type: "error",
              message: "Not connected to any server",
            });
          }

          const client = rcon;
          const targetHost = rconHost;
          const targetPort = rconPort;
          const key = logRefKey(targetHost, targetPort);
          const subscribers = logRefCounts.get(key) ?? 0;
          const isFirstSubscriber = subscribers === 0;

          // Register before awaiting, so that a disconnect happening meanwhile
          // releases the subscription and unregisters the log address.
          logServerKey = key;
          logRefCounts.set(key, subscribers + 1);

          try {
            // Resolve hostname → IP(s) upfront so the log listener can match
            // incoming UDP packets regardless of whether the user connected
            // via hostname, raw IP, or IPv4-mapped IPv6 address.
            // NOTE: UDP source addresses can be spoofed. This IP-based check
            // is not a security boundary — it only routes logs to the correct
            // client. Do not rely on it for authentication.
            const allowedIps = await resolveHostIps(targetHost);

            // Only send logaddress_add when this is the first subscriber
            // for this game server, so we don't spam redundant RCON commands.
            if (isFirstSubscriber) {
              await client.execute(`logaddress_add "${LOG_ADDRESS}:${logReceiver.port}"`);
            }
            if (request !== logRequest) return;

            logListener = (logMsg: LogMessage) => {
              if (
                allowedIps.has(normalizeIp(logMsg.sourceIp)) &&
                logMsg.sourcePort === targetPort
              ) {
                send(socket, { type: "log_event", event: logMsg.event });
              }
            };
            logReceiver.on("log", logListener);
            send(socket, {
              type: "log_streaming",
              enabled: true,
              message: "Log streaming enabled",
            });
            console.log(
              `[LOG] Streaming enabled for ${targetHost} (refs: ${logRefCounts.get(key)})`,
            );
          } catch (err) {
            if (request !== logRequest) return;
            void stopLogStreaming(client);
            send(socket, {
              type: "error",
              message: `Failed to enable log streaming: ${(err as Error).message}`,
            });
          }
          break;
        }

        case "disable_logs": {
          void stopLogStreaming(rcon);
          send(socket, {
            type: "log_streaming",
            enabled: false,
            message: "Log streaming disabled",
          });
          console.log("[LOG] Streaming disabled");
          break;
        }

        default:
          send(socket, {
            type: "error",
            message: `Unknown message type: ${(msg as ClientMessage).type}`,
          });
      }
    });

    socket.on("close", () => {
      console.log("[WS] Client disconnected");
      void closeSession();
    });
  });

  return app;
}

export interface StartOptions extends Omit<AppOptions, "logReceiver"> {
  host: string;
  /** Use 0 to let the system pick a free port. */
  port: number;
}

/** Start the whole backend. */
export async function startServer({ host, port, ...appOptions }: StartOptions) {
  // DISABLED(live-logs): without a receiver, "enable_logs" answers that they are disabled
  // let logReceiver: LogReceiver | undefined;
  //
  // if (LOG_PORT > 0 && LOG_ADDRESS) {
  //   logReceiver = new LogReceiver();
  //   await logReceiver.start(LOG_PORT);
  //   console.log(`[LOG] UDP log receiver listening on port ${LOG_PORT} (address: ${LOG_ADDRESS})`);
  // }

  const app = await buildApp(appOptions);
  // app.addHook("onClose", async () => logReceiver?.stop());
  try {
    const url = await app.listen({ host, port });
    return { app, url };
  } catch (err) {
    // Release everything, so that the caller can try again
    await app.close();
    throw err;
  }
}

async function main(): Promise<void> {
  const config = loadWebConfig();
  // DISABLED(live-logs): remove this warning when enabling them again
  if (process.env.LOG_PORT || process.env.LOG_ADDRESS) {
    console.warn(
      "[LOG] Live logs are temporarily disabled in this version: LOG_PORT and LOG_ADDRESS are ignored",
    );
  }
  const { url } = await startServer({
    host: config.host,
    port: config.port,
    auth: { type: "password", password: config.password },
    allowedOrigins: config.allowedOrigins,
  });

  console.log(`CS2 Web RCON running on ${url}`);
  if (config.passwordGenerated) {
    console.log(`[AUTH] AUTH_PASSWORD is not set. Password for this run: ${config.password}`);
  }
}

// Only auto-start when this file is the entry point (not when imported by tests).
const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}
