import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { startServer } from "@cs2-rcon/server";

const HOST = "127.0.0.1";

export interface Backend {
  /** Where the backend listens, e.g. `http://127.0.0.1:51234`. */
  url: string;
  /** Path opening a session, to be loaded first. */
  loginPath: string;
  close: () => Promise<void>;
}

async function readPort(file: string): Promise<number> {
  try {
    const port: unknown = JSON.parse(await readFile(file, "utf8")).port;
    return Number.isInteger(port) && (port as number) > 0 && (port as number) < 65536
      ? (port as number)
      : 0;
  } catch {
    return 0;
  }
}

/**
 * Start the backend for this machine only, protected by a random token.
 *
 * The page origin includes the port, and browser storage (server history,
 * preferences) belongs to an origin. The port is therefore picked once, saved
 * in `portFile` and reused, unless another program has taken it meanwhile.
 *
 * @param devPort Port imposed by `scripts/dev.js`, in which case nothing is saved.
 */
export async function startBackend(portFile: string, devPort?: number): Promise<Backend> {
  const token = randomBytes(32).toString("base64url");
  const start = (port: number) => startServer({ host: HOST, port, auth: { type: "token", token } });

  const savedPort = devPort ?? (await readPort(portFile));
  const { app, url } = await start(savedPort).catch((err: NodeJS.ErrnoException) => {
    const portUnavailable = err.code === "EADDRINUSE" || err.code === "EACCES";
    if (devPort || savedPort === 0 || !portUnavailable) throw err;
    return start(0);
  });

  const port = Number(new URL(url).port);
  if (port !== savedPort) {
    await writeFile(portFile, JSON.stringify({ port })).catch((err: Error) => {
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
