import { createHash, createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import fastifyCookie from "@fastify/cookie";
import fastifyRateLimit from "@fastify/rate-limit";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

/**
 * How users prove they may use this server:
 * - `password`: web server mode, through a login form
 * - `token`: desktop mode, where the shell generates a random token at startup
 *   and opens `/auth/token?token=<token>`
 *
 * Both end with the same signed session cookie.
 */
export type AuthConfig = { type: "password"; password: string } | { type: "token"; token: string };

export interface AuthOptions {
  auth: AuthConfig;
  /** Origins accepted in addition to the one the page is served from. */
  allowedOrigins?: string[];
}

export interface Auth {
  /** Fastify hook rejecting requests with a foreign origin or no valid session. */
  requireSession: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
}

export const SESSION_COOKIE = "cs2rcon_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LOGIN_ATTEMPTS_PER_MINUTE = 10;

/** Compare two secrets without leaking their content or length through timing. */
export function secretsMatch(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/**
 * Issues stateless session tokens: `<expiry>.<HMAC of expiry>`.
 * The key is derived from the configured secret, so sessions survive a server
 * restart and are all revoked when the secret changes.
 */
export class SessionSigner {
  private readonly key: Buffer;

  constructor(secret: string) {
    this.key = scryptSync(secret, "cs2-rcon-session", 32);
  }

  create(now = Date.now()): string {
    const expiry = String(now + SESSION_TTL_MS);
    return `${expiry}.${this.sign(expiry)}`;
  }

  verify(token: string | undefined, now = Date.now()): boolean {
    const [expiry, signature, ...rest] = token?.split(".") ?? [];
    if (!expiry || !signature || rest.length > 0) return false;
    return secretsMatch(signature, this.sign(expiry)) && Number(expiry) > now;
  }

  private sign(value: string): string {
    return createHmac("sha256", this.key).update(value).digest("base64url");
  }
}

/** Whether a request comes from a page served by this server (or an allowed origin). */
export function isOriginAllowed(
  origin: string | undefined,
  host: string,
  allowedOrigins: string[] = [],
): boolean {
  if (!origin) return false;
  if (allowedOrigins.includes(origin)) return true;
  try {
    return new URL(origin).host === host.toLowerCase();
  } catch {
    return false;
  }
}

/** Register the `/auth/*` routes and return the hook protecting other routes. */
export async function registerAuth(app: FastifyInstance, options: AuthOptions): Promise<Auth> {
  const { auth, allowedOrigins } = options;
  const sessions = new SessionSigner(auth.type === "password" ? auth.password : auth.token);

  await app.register(fastifyCookie);
  await app.register(fastifyRateLimit, { global: false });

  const hasSession = (request: FastifyRequest) => sessions.verify(request.cookies[SESSION_COOKIE]);

  const cookieOptions = (request: FastifyRequest) =>
    ({
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      secure: request.protocol === "https",
    }) as const;

  const startSession = (request: FastifyRequest, reply: FastifyReply) =>
    reply.setCookie(SESSION_COOKIE, sessions.create(), {
      ...cookieOptions(request),
      maxAge: SESSION_TTL_MS / 1000,
    });

  const requireSameOrigin = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isOriginAllowed(request.headers.origin, request.host, allowedOrigins)) {
      return reply.code(403).send({ error: "Origin not allowed" });
    }
  };

  app.get("/auth/session", async (request, reply) => {
    reply.header("cache-control", "no-store");
    return { authenticated: hasSession(request), method: auth.type };
  });

  app.post("/auth/logout", { onRequest: requireSameOrigin }, async (request, reply) => {
    reply.clearCookie(SESSION_COOKIE, cookieOptions(request));
    return { authenticated: false };
  });

  if (auth.type === "password") {
    app.post<{ Body: { password: string } }>(
      "/auth/login",
      {
        onRequest: requireSameOrigin,
        config: { rateLimit: { max: LOGIN_ATTEMPTS_PER_MINUTE, timeWindow: "1 minute" } },
        bodyLimit: 4096,
        schema: {
          body: {
            type: "object",
            required: ["password"],
            properties: { password: { type: "string" } },
          },
        },
      },
      async (request, reply) => {
        if (!secretsMatch(request.body.password, auth.password)) {
          console.warn(`[AUTH] Failed login from ${request.ip}`);
          return reply.code(401).send({ error: "Wrong password" });
        }
        startSession(request, reply);
        return { authenticated: true };
      },
    );
  } else {
    app.get<{ Querystring: { token?: string } }>("/auth/token", async (request, reply) => {
      const { token } = request.query;
      if (typeof token !== "string" || !secretsMatch(token, auth.token)) {
        return reply.code(401).send({ error: "Invalid token" });
      }
      return startSession(request, reply).redirect("/");
    });
  }

  return {
    requireSession: async (request, reply) => {
      const rejected = await requireSameOrigin(request, reply);
      if (rejected) return rejected;
      if (!hasSession(request)) {
        return reply.code(401).send({ error: "Not authenticated" });
      }
    },
  };
}
