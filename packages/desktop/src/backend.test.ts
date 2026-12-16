import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

  it("moves to another port when the saved one is taken", async () => {
    const blocker = net.createServer();
    await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
    const { port } = blocker.address() as net.AddressInfo;
    await writeFile(portFile, JSON.stringify({ port }));

    const { url } = await start();
    expect(new URL(url).port).not.toBe(String(port));
    expect(JSON.parse(await readFile(portFile, "utf8"))).toEqual({
      port: Number(new URL(url).port),
    });
    await new Promise((resolve) => blocker.close(resolve));
  });

  it.each(["", "null", "{}", '{"port":"80"}', '{"port":70000}', '{"port":-1}'])(
    "ignores the invalid port file %j",
    async (content) => {
      await writeFile(portFile, content);
      const { url } = await start();
      expect((await fetch(`${url}/auth/session`)).status).toBe(200);
    },
  );

  it("still starts when the port cannot be saved", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { url } = await start(path.join(directory, "missing", "backend.json"));
    expect((await fetch(`${url}/auth/session`)).status).toBe(200);
    expect(console.warn).toHaveBeenCalled();
  });
});
