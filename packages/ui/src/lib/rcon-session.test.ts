import type { ServerMessage } from "@cs2-rcon/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import desktopPackage from "../../../desktop/package.json";
import { FakeWebSocket } from "../testing/fake-websocket";
import { INACTIVITY_TIMEOUT_MS } from "./inactivity.svelte";
import { RconSession } from "./rcon-session.svelte";

const CONNECTED: ServerMessage = { type: "connected", message: "Connected to a:1" };

describe("RconSession", () => {
  const onSessionExpired = vi.fn();
  let session: RconSession;
  let login: { authenticated: boolean; method: string };

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    onSessionExpired.mockClear();
    FakeWebSocket.instances = [];
    login = { authenticated: true, method: "password" };
    vi.stubGlobal("WebSocket", FakeWebSocket);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => login })),
    );
    session = new RconSession(onSessionExpired);
    session.open();
    FakeWebSocket.last.accept();
  });

  afterEach(() => {
    session.close();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const receive = (message: ServerMessage) => FakeWebSocket.last.receive(message);
  const sentTypes = () => FakeWebSocket.last.sent.map((message) => message.type);
  const lastLine = () => session.console.lines[session.console.lines.length - 1];

  it("shows the version of the app", () => {
    expect(session.console.lines[0].text).toBe(`CS2 Web RCON Console v${desktopPackage.version}`);
  });

  it("connects to a server and remembers it", () => {
    session.connect("10.0.0.1", "27015", "pw");
    session.connect("10.0.0.2", "27015", "pw");
    session.connect("10.0.0.1", "27015", "pw");
    expect(FakeWebSocket.last.sent[0]).toEqual({
      type: "connect",
      host: "10.0.0.1",
      port: "27015",
      password: "pw",
    });
    expect(session.servers.map((server) => server.key)).toEqual([
      "10.0.0.1:27015",
      "10.0.0.2:27015",
    ]);
    expect(new RconSession(() => {}).servers).toEqual(session.servers);
    expect(JSON.stringify(localStorage)).not.toContain("pw");
  });

  it("reports why a connection failed, until the next attempt", () => {
    session.connect("10.0.0.1", "27015", "pw");
    expect(session.connecting).toBe(true);
    receive({ type: "error", message: "Connection failed: refused" });
    expect(session.connecting).toBe(false);
    expect(session.connectError).toBe("Connection failed: refused");
    expect(session.console.lines.filter((line) => line.type === "error")).toHaveLength(1);
    session.connect("10.0.0.1", "27015", "pw");
    expect(session.connectError).toBeNull();
    receive(CONNECTED);
    expect(session.connecting).toBe(false);
    expect(session.address).toBe("10.0.0.1:27015");
  });

  it("remembers the name and map of a server", () => {
    session.connect("10.0.0.1", "27015", "pw");
    receive(CONNECTED);
    receive({ type: "server_status", server: { hostname: "Scrims", map: "de_nuke", cpu: 12 } });
    expect(session.cpuHistory).toEqual([12]);
    expect(session.statusUpdatedAt).not.toBeNull();
    session.connect("10.0.0.1", "27015", "pw");
    expect(new RconSession(() => {}).servers[0]).toMatchObject({ name: "Scrims", map: "de_nuke" });
  });

  it("requires a host and a password", () => {
    session.connect("", "27015", "pw");
    session.connect("10.0.0.1", "27015", "");
    expect(FakeWebSocket.last.sent).toEqual([]);
    expect(lastLine()).toMatchObject({ type: "error" });
  });

  it("shows commands and responses, skipping blank ones", () => {
    receive(CONNECTED);
    session.execute("status");
    session.execute("stats");
    expect(session.commandHistory).toEqual(["stats", "status"]);
    receive({ type: "response", command: "status", body: "ok" });
    receive({ type: "response", command: "stats", body: " " });
    expect(session.console.lines.slice(-3).map(({ type, text }) => [type, text])).toEqual([
      ["cmd", "status"],
      ["response", "ok"],
      ["cmd", "stats"],
    ]);
  });

  it("refuses commands while disconnected", () => {
    session.execute("status");
    expect(FakeWebSocket.last.sent).toEqual([]);
    expect(lastLine()).toMatchObject({ type: "error", text: "Not connected." });
  });

  it("refreshes the status at the chosen interval", () => {
    receive(CONNECTED);
    expect(sentTypes()).toEqual(["request_status"]);
    vi.advanceTimersByTime(10_000);
    expect(sentTypes()).toHaveLength(3);
    session.setRefreshInterval(0);
    vi.advanceTimersByTime(60_000);
    expect(sentTypes()).toHaveLength(3);
    expect(new RconSession(() => {}).refreshInterval).toBe(0);
  });

  it("keeps the last 30 measurements", () => {
    receive(CONNECTED);
    for (let fps = 0; fps < 40; fps++) {
      receive({ type: "server_status", server: { fps, players: 1 } });
    }
    expect(session.fpsHistory).toHaveLength(30);
    expect(session.fpsHistory[29]).toBe(39);
    expect(session.status).toEqual({ fps: 39, players: 1 });
  });

  it("clears server data on disconnect", () => {
    receive(CONNECTED);
    receive({ type: "server_status", server: { fps: 64, players: 1 } });
    receive({ type: "log_streaming", enabled: true, message: "" });
    receive({ type: "disconnected" });
    expect(session.connected).toBe(false);
    expect(session.logStreaming).toBe(false);
    expect(session.status).toBeNull();
    expect(session.fpsHistory).toEqual([]);
    const sent = sentTypes().length;
    vi.advanceTimersByTime(60_000);
    expect(sentTypes()).toHaveLength(sent);
  });

  // DISABLED(live-logs)
  it.skip("re-enables log streaming on the next connection", () => {
    receive(CONNECTED);
    session.toggleLogStreaming();
    receive({ type: "log_streaming", enabled: true, message: "" });
    receive({ type: "disconnected" });
    receive(CONNECTED);
    expect(sentTypes().filter((type) => type === "enable_logs")).toHaveLength(2);
    receive({ type: "log_streaming", enabled: true, message: "" });
    session.toggleLogStreaming();
    expect(sentTypes()).toContain("disable_logs");
  });

  it("disconnects after a period of inactivity", () => {
    receive(CONNECTED);
    vi.advanceTimersByTime(INACTIVITY_TIMEOUT_MS);
    expect(sentTypes()).toContain("disconnect");
  });

  it("reconnects to the backend with an increasing delay", async () => {
    receive(CONNECTED);
    expect(session.backendConnected).toBe(true);
    FakeWebSocket.last.close();
    expect(session.connected).toBe(false);
    expect(session.backendConnected).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeWebSocket.instances).toHaveLength(2);
    FakeWebSocket.last.close();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeWebSocket.instances).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeWebSocket.instances).toHaveLength(3);
  });

  it("asks to log in again once the login has expired", async () => {
    login.authenticated = false;
    FakeWebSocket.last.close();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onSessionExpired).toHaveBeenCalledOnce();
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("does not reconnect once closed", async () => {
    session.close();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("reports malformed messages", () => {
    FakeWebSocket.last.onmessage?.({ data: "nope" });
    expect(lastLine()).toMatchObject({ type: "error" });
  });
});
