// Runs the desktop app on top of the Vite dev server, to hot reload the interface.
// Quitting the app, or pressing Ctrl+C, stops everything.
import { spawn } from "node:child_process";
import net from "node:net";
import { fileURLToPath } from "node:url";
import electron from "electron";
import { createServer } from "vite";

const uiDirectory = fileURLToPath(new URL("../../ui", import.meta.url));
const desktopDirectory = fileURLToPath(new URL("..", import.meta.url));

/** Vite needs to know the backend port before Electron starts it. */
async function findFreePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

const backendPort = await findFreePort();
const target = `http://127.0.0.1:${backendPort}`;

const vite = await createServer({
  root: uiDirectory,
  server: { proxy: { "/auth": { target }, "/ws": { target, ws: true } } },
});
await vite.listen();
vite.printUrls();

const child = spawn(electron, [desktopDirectory, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: {
    ...process.env,
    DESKTOP_UI_URL: vite.resolvedUrls.local[0],
    DESKTOP_BACKEND_PORT: String(backendPort),
  },
});

process.on("SIGINT", () => child.kill());
child.on("exit", async (code) => {
  await vite.close();
  process.exit(code ?? 0);
});
