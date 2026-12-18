import { randomBytes, randomInt } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { startServer } from "@cs2-rcon/server";

const HOST = "127.0.0.1";

/**
 * New ports are picked below the ranges that systems use for outgoing
 * connections (49152 and up on Windows, 32768 and up on Linux). Hyper-V, WSL
 * and Docker also reserve blocks of that range on Windows.
 */
const MIN_NEW_PORT = 20_000;
const MAX_NEW_PORT = 32_768;
const NEW_PORT_ATTEMPTS = 10;

export interface Backend {
  /** Where the backend listens, e.g. `http://127.0.0.1:51234`. */
  url: string;
  /** Path opening a session, to be loaded first. */
  loginPath: string;
  close: () => Promise<void>;
}

export interface BackendOptions {
  /** Built frontend to serve. */
  uiDirectory: string;
  /** File remembering the ports across launches. */
  portFile: string;
  /** Port imposed by `scripts/dev.js`, in which case nothing is saved. */
  devPort?: number;
}

function isPort(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0 && (value as number) < 65536;
}

async function readPorts(file: string): Promise<number[]> {
  try {
    return JSON.parse(await readFile(file, "utf8")).ports.filter(isPort);
  } catch {
    return [];
  }
}

function isPortUnavailable(err: unknown): boolean {
  return ["EADDRINUSE", "EACCES"].includes((err as NodeJS.ErrnoException).code ?? "");
}

/**
 * Start the backend for this machine only, protected by a random token.
 *
 * The page origin includes the port, and browser storage (server history,
 * preferences) belongs to an origin. The port is therefore saved in `portFile`
 * and reused. When another program has taken it, a second port is saved after
 * it: the first one is still preferred, for its data to come back.
 */
export async function startBackend({
  uiDirectory,
  portFile,
  devPort,
}: BackendOptions): Promise<Backend> {
  const token = randomBytes(32).toString("base64url");
  const start = (port: number) =>
    startServer({ host: HOST, port, uiDirectory, auth: { type: "token", token } });

  const savedPorts = devPort ? [devPort] : await readPorts(portFile);
  const newPorts = devPort
    ? []
    : Array.from({ length: NEW_PORT_ATTEMPTS }, () => randomInt(MIN_NEW_PORT, MAX_NEW_PORT));
  const candidates = [...savedPorts, ...newPorts];

  let port = candidates.shift()!;
  let started: Awaited<ReturnType<typeof start>> | undefined;
  while (!started) {
    try {
      started = await start(port);
    } catch (err) {
      const next = candidates.shift();
      if (next === undefined || !isPortUnavailable(err)) throw err;
      port = next;
    }
  }
  const { app, url } = started;

  if (!savedPorts.includes(port)) {
    const content = JSON.stringify({ ports: [...savedPorts, port] });
    await writeFile(portFile, content).catch((err: Error) => {
      console.warn("[APP] Could not save the port, preferences may be lost:", err.message);
    });
  }

  return {
    url,
    loginPath: `/auth/token?token=${token}`,
    close: async () => {
      await app.close();
    },
  };
}
