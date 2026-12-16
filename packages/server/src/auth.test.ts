import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE, SessionSigner, isOriginAllowed, type AuthOptions } from "./auth.js";
import { loadWebConfig } from "./config.js";
import { buildApp, startServer } from "./index.js";

const PASSWORD = "correct horse";
const HOST = "localhost:3000";
const ORIGIN = `http://${HOST}`;
const DAY = 24 * 60 * 60 * 1000;

describe("SessionSigner", () => {
  const signer = new SessionSigner("secret");

  it("accepts its own tokens until they expire", () => {
    const token = signer.create(0);
    expect(signer.verify(token, DAY)).toBe(true);
    expect(signer.verify(token, 8 * DAY)).toBe(false);
  });

  it("accepts tokens across restarts, but not after a secret change", () => {
    const token = signer.create();
    expect(new SessionSigner("secret").verify(token)).toBe(true);
    expect(new SessionSigner("other").verify(token)).toBe(false);
  });

  it("rejects forged and malformed tokens", () => {
    const [expiry, signature] = signer.create().split(".");
    expect(signer.verify(`${Number(expiry) + 1}.${signature}`)).toBe(false);
    for (const token of [undefined, "", ".", "abc", `${expiry}.`, `${expiry}.${signature}.x`]) {
      expect(signer.verify(token)).toBe(false);
    }
  });
});

describe("isOriginAllowed", () => {
  it.each([
    ["http://localhost:3000", "localhost:3000", true],
    ["https://rcon.example.com", "rcon.example.com", true],
    ["http://localhost:4000", "localhost:3000", false],
    ["https://evil.example", "localhost:3000", false],
    ["null", "localhost:3000", false],
    [undefined, "localhost:3000", false],
  ])("origin %s on host %s -> %s", (origin, host, expected) => {
    expect(isOriginAllowed(origin, host)).toBe(expected);
  });

  it("accepts explicitly allowed origins", () => {
    expect(isOriginAllowed("https://a.example", HOST, ["https://a.example"])).toBe(true);
  });
});

describe("loadWebConfig", () => {
  it("is local and password-protected by default", () => {
    const config = loadWebConfig({});
    expect(config).toMatchObject({ host: "127.0.0.1", port: 3000, passwordGenerated: true });
    expect(config.password.length).toBeGreaterThanOrEqual(16);
    expect(loadWebConfig({}).password).not.toBe(config.password);
  });

  it("reads the environment", () => {
    expect(
      loadWebConfig({
        HOST: "0.0.0.0",
        PORT: "8080",
        AUTH_PASSWORD: PASSWORD,
        ALLOWED_ORIGINS: "https://a.example/, http://b.example:81",
      }),
    ).toEqual({
      host: "0.0.0.0",
      port: 8080,
      password: PASSWORD,
      passwordGenerated: false,
      allowedOrigins: ["https://a.example", "http://b.example:81"],
    });
  });

  it("refuses short passwords and invalid origins", () => {
    expect(() => loadWebConfig({ AUTH_PASSWORD: "short" })).toThrow("AUTH_PASSWORD");
    expect(() => loadWebConfig({ ALLOWED_ORIGINS: "a.example" })).toThrow("ALLOWED_ORIGINS");
  });
});

describe("authentication over HTTP", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  async function setup(options: AuthOptions = { auth: { type: "password", password: PASSWORD } }) {
    app = await buildApp(options);
    await app.ready();
  }

  const login = (password: unknown, headers: Record<string, string> = {}) =>
    app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { host: HOST, origin: ORIGIN, ...headers },
      payload: { password },
    });

  const openSocket = (headers: Record<string, string>) =>
    app.injectWS("/ws", { headers: { host: HOST, ...headers } });

  it("opens a session with the right password", async () => {
    await setup();
    const response = await login(PASSWORD);
    expect(response.statusCode).toBe(200);
    expect(response.cookies[0]).toMatchObject({
      name: SESSION_COOKIE,
      httpOnly: true,
      sameSite: "Strict",
      path: "/",
    });
    expect(response.cookies[0].secure).toBeUndefined();

    const cookie = `${SESSION_COOKIE}=${response.cookies[0].value}`;
    const session = await app.inject({ url: "/auth/session", headers: { cookie } });
    expect(session.json()).toEqual({ authenticated: true, method: "password" });

    const ws = await openSocket({ origin: ORIGIN, cookie });
    ws.terminate();
  });

  it("marks the cookie as secure behind an HTTPS proxy", async () => {
    await setup();
    const response = await login(PASSWORD, { "x-forwarded-proto": "https" });
    expect(response.cookies[0].secure).toBe(true);
  });

  it("refuses wrong passwords and foreign origins", async () => {
    await setup();
    const wrong = await login("nope");
    expect(wrong.statusCode).toBe(401);
    expect(wrong.cookies).toEqual([]);
    expect((await login(PASSWORD, { origin: "https://evil.example" })).statusCode).toBe(403);
    expect((await login({ a: 1 })).statusCode).toBe(400);
  });

  it("limits login attempts per client address", async () => {
    await setup();
    for (let i = 0; i < 10; i++) await login("nope", { "x-forwarded-for": "1.2.3.4" });
    expect((await login(PASSWORD, { "x-forwarded-for": "1.2.3.4" })).statusCode).toBe(429);
    expect((await login(PASSWORD, { "x-forwarded-for": "5.6.7.8" })).statusCode).toBe(200);
  });

  it("protects the WebSocket with both the session and the origin", async () => {
    await setup();
    const cookie = `${SESSION_COOKIE}=${(await login(PASSWORD)).cookies[0].value}`;
    await expect(openSocket({ origin: ORIGIN })).rejects.toThrow("401");
    await expect(openSocket({ origin: ORIGIN, cookie: `${SESSION_COOKIE}=1.x` })).rejects.toThrow(
      "401",
    );
    await expect(openSocket({ origin: "https://evil.example", cookie })).rejects.toThrow("403");
    await expect(openSocket({ cookie })).rejects.toThrow("403");
  });

  it("clears the cookie on logout", async () => {
    await setup();
    const response = await app.inject({
      method: "POST",
      url: "/auth/logout",
      headers: { host: HOST, origin: ORIGIN },
    });
    expect(response.cookies[0]).toMatchObject({ name: SESSION_COOKIE, value: "" });
  });

  it("exchanges the desktop token for a session, and disables password login", async () => {
    await setup({ auth: { type: "token", token: "desktop-token" } });
    expect((await app.inject("/auth/token")).statusCode).toBe(401);
    expect((await app.inject("/auth/token?token=wrong")).statusCode).toBe(401);
    expect((await login("desktop-token")).statusCode).toBe(404);

    const response = await app.inject("/auth/token?token=desktop-token");
    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe("/");
    const cookie = `${SESSION_COOKIE}=${response.cookies[0].value}`;
    const ws = await openSocket({ origin: ORIGIN, cookie });
    ws.terminate();
  });

  it("starts on a free local port, as the desktop shell will do", async () => {
    const started = await startServer({
      host: "127.0.0.1",
      port: 0,
      auth: { type: "token", token: "t" },
    });
    app = started.app;
    expect(started.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const response = await fetch(`${started.url}/auth/session`);
    expect(await response.json()).toEqual({ authenticated: false, method: "token" });
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
  });
});
