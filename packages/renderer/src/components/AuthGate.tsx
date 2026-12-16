import { useCallback, useEffect, useState } from "react";
import { App } from "../App.tsx";
import { fetchSession, logout, type SessionInfo } from "../auth.ts";
import { Login } from "./Login.tsx";

const RETRY_DELAY_MS = 2000;

/** Shows the app only once the server has confirmed the session. */
export function AuthGate() {
  const [session, setSession] = useState<SessionInfo | null>(null);

  useEffect(() => {
    let disposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      try {
        const info = await fetchSession();
        if (!disposed) setSession(info);
      } catch {
        if (!disposed) retryTimer = setTimeout(load, RETRY_DELAY_MS);
      }
    }

    load();
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
    };
  }, []);

  const setAuthenticated = useCallback((authenticated: boolean) => {
    setSession((prev) => prev && { ...prev, authenticated });
  }, []);

  const handleSessionExpired = useCallback(() => setAuthenticated(false), [setAuthenticated]);

  const handleLogout = useCallback(async () => {
    try {
      await logout();
      setAuthenticated(false);
    } catch (err) {
      // The cookie is still valid: stay on the page rather than pretend otherwise
      console.error("Logout failed:", err);
    }
  }, [setAuthenticated]);

  if (!session) return <div className="login-screen">Connecting to the server...</div>;

  if (!session.authenticated) {
    return <Login method={session.method} onSuccess={() => setAuthenticated(true)} />;
  }

  return (
    <App
      onSessionExpired={handleSessionExpired}
      onLogout={session.method === "password" ? handleLogout : undefined}
    />
  );
}
