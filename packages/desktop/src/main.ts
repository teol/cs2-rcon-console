import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { BrowserWindow, Menu, app, dialog, session, shell } from "electron";
import { startBackend, type Backend } from "./backend.js";
import { isAppUrl, isExternalWebUrl } from "./navigation.js";

const APP_NAME = "CS2 RCON Console";
const BACKGROUND_COLOR = "#0a0e14";
const SHUTDOWN_TIMEOUT_MS = 3_000;

/** The packaged app embeds the built frontend, see `electron-builder.yml`. */
const UI_DIRECTORY = path.join(app.getAppPath(), app.isPackaged ? "ui" : "../ui/dist");

/** Set by `scripts/dev.js`: the Vite dev server, which proxies to our backend. */
const DEV_UI_URL = app.isPackaged ? undefined : process.env.DESKTOP_UI_URL;
const DEV_BACKEND_PORT = DEV_UI_URL ? Number(process.env.DESKTOP_BACKEND_PORT) : undefined;

let backend: Backend | null = null;
let mainWindow: BrowserWindow | null = null;

async function createWindow({ url, loginPath }: Backend): Promise<void> {
  const uiUrl = DEV_UI_URL ?? url;
  const { origin } = new URL(uiUrl);

  const window = new BrowserWindow({
    title: APP_NAME,
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    show: false,
    backgroundColor: BACKGROUND_COLOR,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  mainWindow = window;
  let closing = false;
  window.on("close", () => (closing = true));
  window.on("closed", () => (mainWindow = null));
  window.once("ready-to-show", () => window.show());

  // The window only ever shows our interface: links go to the default browser
  window.webContents.setWindowOpenHandler((details) => {
    if (isExternalWebUrl(details.url)) void shell.openExternal(details.url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event) => {
    if (!isAppUrl(event.url, origin)) event.preventDefault();
  });

  try {
    await window.loadURL(new URL(loginPath, uiUrl).href);
  } catch (err) {
    // Closing the window while it loads is not a failure. The load may be
    // interrupted just before the window reports that it is closing.
    await setImmediate();
    if (closing || window.isDestroyed()) return;
    // The original message contains the login token
    throw new Error(`The interface could not be loaded (${(err as NodeJS.ErrnoException).code})`);
  }
}

async function start(): Promise<void> {
  // Our interface needs no camera, location, notification...
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  );
  // The default menu is only useful on macOS, where it provides copy and paste
  if (app.isPackaged && process.platform !== "darwin") Menu.setApplicationMenu(null);

  backend = await startBackend({
    uiDirectory: UI_DIRECTORY,
    portFile: path.join(app.getPath("userData"), "backend.json"),
    devPort: DEV_BACKEND_PORT,
  });
  console.log(`[APP] Backend running on ${backend.url}`);
  await createWindow(backend);
}

async function stopBackend(): Promise<void> {
  const running = backend;
  backend = null;
  const timeout = new Promise((resolve) => setTimeout(resolve, SHUTDOWN_TIMEOUT_MS));
  await Promise.race([running?.close(), timeout]).catch((err: Error) => {
    console.error("[APP] Backend did not stop cleanly:", err);
  });
}

// Keep data and the single instance lock apart from an installed version
app.setName(app.isPackaged ? APP_NAME : `${APP_NAME} (dev)`);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow?.isMinimized()) mainWindow.restore();
    mainWindow?.focus();
  });

  app.on("window-all-closed", () => app.quit());

  app.on("will-quit", (event) => {
    if (!backend) return;
    event.preventDefault();
    // Not app.quit(): it is ignored while the current attempt is being cancelled
    void stopBackend().then(() => app.exit());
  });

  app
    .whenReady()
    .then(start)
    .catch((err: Error) => {
      console.error("[APP] Failed to start:", err);
      dialog.showErrorBox(`${APP_NAME} could not start`, err.message);
      app.exit(1);
    });
}
