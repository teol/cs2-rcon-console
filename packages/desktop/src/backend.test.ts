import { mkdtemp, rm, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startBackend, type Backend } from "./backend.js";

describe("startBackend", () => {
  let directory: string;
  let portFile: string;
  const running: Backend[] = [];

  beforeEach(async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), "cs2-rcon-"));
    portFile = path.join(directory, "backend.json");
  });

  afterEach(async () => {
    await Promise.all(running.splice(0).map((backend) => backend.close()));
    await rm(directory, { recursive: true });
    vi.restoreAllMocks();
  });

  async function start(file = portFile) {
    const backend = await startBackend({ uiDirectory: directory, portFile: file });
    running.push(backend);
    return backend;
  }

  async function stop() {
    await running.pop()!.close();
  }

  it("listens locally and opens a session with its token only", async () => {
    const { url, loginPath } = await start();
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const login = await fetch(url + loginPath, { redirect: "manual" });
    expect(login.status).toBe(302);
    expect(login.headers.get("set-cookie")).toContain("HttpOnly");
    expect((await fetch(`${url}/auth/token?token=guess`)).status).toBe(401);
  });

  it("serves the given frontend", async () => {
    await writeFile(path.join(directory, "index.html"), "<h1>Hello</h1>");
    const { url } = await start();
    expect(await (await fetch(url)).text()).toBe("<h1>Hello</h1>");
  });

  it("keeps the same port across restarts, with a new token", async () => {
    const first = await start();
    await stop();
    const second = await start();
    expect(second.url).toBe(first.url);
    expect(second.loginPath).not.toBe(first.loginPath);
  });

  it("picks its first port outside the ranges used for outgoing connections", async () => {
    const { url } = await start();
    const port = Number(new URL(url).port);
    expect(port).toBeGreaterThanOrEqual(20_000);
    expect(port).toBeLessThan(32_768);
  });

  describe("when the saved port is taken", () => {
    let blocker: net.Server;
    let original: string;

    beforeEach(async () => {
      original = (await start()).url;
      await stop();
      blocker = net.createServer();
      const port = Number(new URL(original).port);
      await new Promise<void>((resolve) => blocker.listen(port, "127.0.0.1", resolve));
    });

    afterEach(async () => {
      if (blocker.listening) await new Promise((resolve) => blocker.close(resolve));
    });

    it("moves to another port, and keeps using it while the conflict lasts", async () => {
      const first = await start();
      expect(first.url).not.toBe(original);
      await stop();
      expect((await start()).url).toBe(first.url);
    });

    it("returns to the saved port once it is free again", async () => {
      await start();
      await stop();
      await new Promise((resolve) => blocker.close(resolve));
      expect((await start()).url).toBe(original);
    });
  });

  it.each([
    "",
    "null",
    "{}",
    '{"ports":25000}',
    '{"ports":["80"]}',
    '{"ports":[70000]}',
    '{"ports":[-1]}',
    '{"ports":[0]}',
  ])("ignores the invalid port file %j", async (content) => {
    await writeFile(portFile, content);
    const { url } = await start();
    expect((await fetch(`${url}/auth/session`)).status).toBe(200);
  });

  it("still starts when the port cannot be saved", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { url } = await start(path.join(directory, "missing", "backend.json"));
    expect((await fetch(`${url}/auth/session`)).status).toBe(200);
    expect(console.warn).toHaveBeenCalled();
  });
});
