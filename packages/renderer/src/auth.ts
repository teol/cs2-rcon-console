export interface SessionInfo {
  authenticated: boolean;
  method: "password" | "token";
}

export async function fetchSession(): Promise<SessionInfo> {
  const response = await fetch("/auth/session");
  if (!response.ok) throw new Error(`Unexpected status ${response.status}`);
  return response.json();
}

/** Returns an error message, or `null` once logged in. */
export async function login(password: string): Promise<string | null> {
  try {
    const response = await fetch("/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (response.ok) return null;
    if (response.status === 401) return "Wrong password.";
    if (response.status === 429) return "Too many attempts. Try again in a minute.";
    if (response.status === 403) return "This address is not allowed (see ALLOWED_ORIGINS).";
    return `Login failed (status ${response.status}).`;
  } catch {
    return "Cannot reach the server.";
  }
}

export async function logout(): Promise<void> {
  await fetch("/auth/logout", { method: "POST" });
}
