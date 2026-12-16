import { useState, type FormEvent } from "react";
import { login, type SessionInfo } from "../auth.ts";

interface LoginProps {
  method: SessionInfo["method"];
  onSuccess: () => void;
}

export function Login({ method, onSuccess }: LoginProps) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    const message = await login(password);
    setPending(false);
    setError(message);
    if (message === null) onSuccess();
  }

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={handleSubmit}>
        <div className="logo">
          CS2 RCON <span>Console</span>
        </div>
        {method === "token" ? (
          <p>This session has expired. Restart the application.</p>
        ) : (
          <>
            <div className="input-group">
              <label htmlFor="accessPassword">Access password</label>
              <input
                id="accessPassword"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
            </div>
            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn btn-connect" type="submit" disabled={pending || !password}>
              Log in
            </button>
          </>
        )}
      </form>
    </div>
  );
}
