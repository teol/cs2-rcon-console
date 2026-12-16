import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LogReceiver } from "@cs2-rcon/core";
import type { ClientMessage, ServerMessage } from "@cs2-rcon/shared";
import { FakeRconServer } from "../../core/src/testing/fake-rcon-server.js";
import { buildApp, logRefCounts } from "./index.js";

const PASSWORD = "correct horse";
const HOST = "localhost:3000";
const ORIGIN = `http://${HOST}`;

type App = Awaited<ReturnType<typeof buildApp>>;
type Socket = Awaited<ReturnType<App["injectWS"]>>;

const LOG_EVENT = { timestamp: "", category: "other", message: "hello", raw: "hello" };

describe("WebSocket session", () => {
  let rconServer: FakeRconServer;
  let logReceiver: EventEmitter;
  let app: App;
  let ws: Socket;
  let messages: ServerMessage[];
  let cookie: string;

  const openSocket = () => app.injectWS("/ws", { headers: { host: HOST, origin: ORIGIN, cookie } });

  beforeEach(async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    rconServer = await new FakeRconServer().start();
    logReceiver = Object.assign(new EventEmitter(), { listening: true, port: 9001 });
    app = await buildApp({
      logReceiver: logReceiver as unknown as LogReceiver,
      auth: { type: "password", password: PASSWORD },
    });
    await app.ready();
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { host: HOST, origin: ORIGIN },
      payload: { password: PASSWORD },
    });
    cookie = login.cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
    ws = await openSocket();
    messages = [];
    ws.on("message", (raw: Buffer) => messages.push(JSON.parse(raw.toString())));
  });

  afterEach(async () => {
    ws.terminate();
    // Let the session finish its cleanup before tearing the servers down
    await vi.waitFor(() => expect(rconServer.sockets.size).toBe(0));
    await app.close();
    await rconServer.stop();
    logRefCounts.clear();
    vi.restoreAllMocks();
  });

  const sendMessage = (msg: ClientMessage) => ws.send(JSON.stringify(msg));
  const count = (type: ServerMessage["type"]) => messages.filter((m) => m.type === type).length;
  const received = (type: ServerMessage["type"], times = 1) =>
    vi.waitFor(() => expect(count(type)).toBe(times));
  const logCommands = () =>
    rconServer.commands.filter((c) => c.startsWith("logaddress")).map((c) => c.split(" ")[0]);
  const emitLog = () =>
    logReceiver.emit("log", {
      sourceIp: "127.0.0.1",
      sourcePort: rconServer.port,
      event: LOG_EVENT,
    });
  const connectMessage = (password = "pw"): ClientMessage => ({
    type: "connect",
    host: "127.0.0.1",
    port: String(rconServer.port),
    password,
  });

  async function connectWithLogs() {
    sendMessage(connectMessage());
    await received("connected");
    sendMessage({ type: "enable_logs" });
    await received("log_streaming");
  }

  it("streams logs while connected", async () => {
    await connectWithLogs();
    emitLog();
    await received("log_event");
  });

  it("stops streaming and unregisters the log address on disconnect", async () => {
    await connectWithLogs();
    sendMessage({ type: "disconnect" });
    await received("disconnected");

    expect(logReceiver.listenerCount("log")).toBe(0);
    expect(logRefCounts.size).toBe(0);
    await vi.waitFor(() => expect(logCommands()).toEqual(["logaddress_add", "logaddress_del"]));
    await vi.waitFor(() => expect(rconServer.sockets.size).toBe(0));
    expect(count("disconnected")).toBe(1);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("unregisters the log address when the browser goes away", async () => {
    await connectWithLogs();
    ws.terminate();
    await vi.waitFor(() => expect(logCommands()).toEqual(["logaddress_add", "logaddress_del"]));
    await vi.waitFor(() => expect(rconServer.sockets.size).toBe(0));
    expect(logReceiver.listenerCount("log")).toBe(0);
  });

  it("stops streaming when the game server drops the connection", async () => {
    await connectWithLogs();
    rconServer.dropConnections();
    await received("disconnected");
    expect(logReceiver.listenerCount("log")).toBe(0);
    expect(logRefCounts.size).toBe(0);
  });

  it("keeps the log address registered while another client is streaming", async () => {
    await connectWithLogs();
    const other = await openSocket();
    const otherTypes: string[] = [];
    other.on("message", (raw: Buffer) => otherTypes.push(JSON.parse(raw.toString()).type));
    other.send(JSON.stringify(connectMessage()));
    await vi.waitFor(() => expect(otherTypes).toContain("connected"));
    other.send(JSON.stringify({ type: "enable_logs" }));
    await vi.waitFor(() => expect(otherTypes).toContain("log_streaming"));

    sendMessage({ type: "disconnect" });
    await vi.waitFor(() => expect(rconServer.sockets.size).toBe(1));
    expect(logCommands()).toEqual(["logaddress_add"]);
    emitLog();
    await vi.waitFor(() => expect(otherTypes).toContain("log_event"));
    other.terminate();
  });

  it("ends up disabled when logs are toggled faster than the server answers", async () => {
    sendMessage(connectMessage());
    await received("connected");
    sendMessage({ type: "enable_logs" });
    sendMessage({ type: "enable_logs" });
    sendMessage({ type: "disable_logs" });
    sendMessage({ type: "command", command: "status" });
    await received("response");
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(logReceiver.listenerCount("log")).toBe(0);
    expect(logRefCounts.size).toBe(0);
    expect(messages.filter((m) => m.type === "log_streaming").at(-1)).toMatchObject({
      enabled: false,
    });
  });

  it.each(["null", "[]", "nope", '{"type":1}', '{"type":"connect","host":{}}'])(
    "survives the malformed message %s",
    async (raw) => {
      ws.send(raw);
      await received("error");
      sendMessage(connectMessage());
      await received("connected");
    },
  );

  it("rejects an invalid port", async () => {
    sendMessage({ ...connectMessage(), port: "70000" });
    await received("error");
    expect(messages).toEqual([{ type: "error", message: "Invalid port" }]);
  });

  it("reports a wrong password and leaves no connection open", async () => {
    sendMessage(connectMessage("nope"));
    await received("error");
    expect(count("connected")).toBe(0);
    await vi.waitFor(() => expect(rconServer.sockets.size).toBe(0));
  });

  it("keeps a single RCON connection when connecting twice", async () => {
    sendMessage(connectMessage());
    sendMessage(connectMessage());
    await received("connected");
    await vi.waitFor(() => expect(rconServer.sockets.size).toBe(1));
    sendMessage({ type: "command", command: "say Zoé" });
    await received("response");
    expect(rconServer.commands).toEqual(["say Zoé"]);
  });
});
