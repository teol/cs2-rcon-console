import { fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FakeWebSocket } from "../testing/fake-websocket";
import AuthGate from "./AuthGate.svelte";

describe("AuthGate", () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup(session: { authenticated: boolean; method: string }, loginStatus = 200) {
    vi.stubGlobal("WebSocket", FakeWebSocket);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: url !== "/auth/login" || loginStatus === 200,
        status: url === "/auth/login" ? loginStatus : 200,
        json: async () => session,
      })),
    );
    render(AuthGate);
  }

  async function submitPassword() {
    await fireEvent.input(await screen.findByLabelText("Access password"), {
      target: { value: "a password" },
    });
    await fireEvent.click(screen.getByRole("button", { name: "Log in" }));
  }

  it("opens the app after login, and returns to the login on logout", async () => {
    setup({ authenticated: false, method: "password" });
    await submitPassword();
    await fireEvent.click(await screen.findByRole("button", { name: "Log out" }));
    await screen.findByLabelText("Access password");
    expect(fetch).toHaveBeenCalledWith("/auth/logout", { method: "POST" });
  });

  it("explains a refused login", async () => {
    setup({ authenticated: false, method: "password" }, 401);
    await submitPassword();
    expect((await screen.findByRole("alert")).textContent).toBe("Wrong password.");
  });

  it("offers neither login nor logout in the desktop app", async () => {
    setup({ authenticated: true, method: "token" });
    await screen.findByText("Not connected");
    expect(screen.queryByRole("button", { name: "Log out" })).toBeNull();
  });
});
