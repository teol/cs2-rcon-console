import { randomBytes } from "node:crypto";

const MIN_PASSWORD_LENGTH = 8;

export interface WebConfig {
  host: string;
  port: number;
  password: string;
  /** True when no password was configured and a random one was generated. */
  passwordGenerated: boolean;
  allowedOrigins: string[];
}

/** Read the web server configuration from environment variables. */
export function loadWebConfig(env: NodeJS.ProcessEnv = process.env): WebConfig {
  const password = env.AUTH_PASSWORD ?? "";
  if (password && password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`AUTH_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }

  const allowedOrigins = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      const origin = URL.canParse(value) ? new URL(value).origin : "null";
      if (origin === "null") {
        throw new Error(`Invalid origin in ALLOWED_ORIGINS: "${value}"`);
      }
      return origin;
    });

  return {
    host: env.HOST || "127.0.0.1",
    port: Number(env.PORT) || 3000,
    password: password || randomBytes(12).toString("base64url"),
    passwordGenerated: !password,
    allowedOrigins,
  };
}
