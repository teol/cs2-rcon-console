import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeWebSocket } from "../testing/fake-websocket";
import App from "./App.svelte";

const PLAYER = {
  userid: 2,
  name: "Alice",
  steamId: "STEAM_1:0:1",
  connected: "04:23",
  ping: 45,
  loss: 0,
  state: "active",
};

describe("App", () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.stubGlobal("WebSocket", FakeWebSocket);
    // jsdom does not implement modal dialogs
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
    render(App, { onSessionExpired: () => {} });
    FakeWebSocket.last.accept();
    FakeWebSocket.last.receive({ type: "connected", message: "Connected" });
    FakeWebSocket.last.receive({ type: "player_list", players: [PLAYER] });
    await tick();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const commands = () =>
    FakeWebSocket.last.sent.flatMap((msg) => (msg.type === "command" ? [msg.command] : []));

  async function type(element: HTMLElement, value: string) {
    await fireEvent.input(element, { target: { value } });
  }

  async function openDialog(button: string) {
    await fireEvent.click(screen.getByTitle(button));
  }

  it("sends the typed command and browses history with the arrows", async () => {
    const input = screen.getByLabelText<HTMLInputElement>("RCON command");
    const submit = () => fireEvent.submit(input.form!);
    await type(input, " status ");
    await submit();
    await type(input, "stats");
    await submit();
    await submit();
    expect(commands()).toEqual(["status", "stats"]);
    expect(input.value).toBe("");

    const values: string[] = [];
    for (const key of ["ArrowUp", "ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown"]) {
      await fireEvent.keyDown(input, { key });
      values.push(input.value);
    }
    expect(values).toEqual(["stats", "status", "status", "stats", ""]);
  });

  it("keeps the typed text when there is no older command", async () => {
    const input = screen.getByLabelText<HTMLInputElement>("RCON command");
    await type(input, "sv_che");
    await fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.value).toBe("sv_che");

    await type(input, "kick bob");
    await fireEvent.submit(input.form!);
    await fireEvent.keyDown(input, { key: "ArrowUp" });
    await type(input, "kick alice");
    await fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.value).toBe("kick alice");
  });

  it("disconnects whatever the connection fields contain", async () => {
    await type(screen.getByLabelText("Port"), "27015.5");
    await fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    expect(FakeWebSocket.last.sent.at(-1)).toEqual({ type: "disconnect" });
  });

  it("connects with the port given as text", async () => {
    FakeWebSocket.last.receive({ type: "disconnected" });
    await tick();
    await type(screen.getByLabelText("Host / IP"), " 10.0.0.1 ");
    await type(screen.getByLabelText("Port"), "27016");
    await type(screen.getByLabelText("RCON Password"), "secret");
    await fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(FakeWebSocket.last.sent.at(-1)).toEqual({
      type: "connect",
      host: "10.0.0.1",
      port: "27016",
      password: "secret",
    });

    await type(screen.getByLabelText("Port"), "1");
    await fireEvent.click(screen.getByRole("button", { name: "10.0.0.1:27016" }));
    expect(screen.getByLabelText<HTMLInputElement>("Port").value).toBe("27016");
  });

  it("runs quick commands", async () => {
    await fireEvent.click(screen.getByRole("button", { name: "Maps" }));
    await fireEvent.click(screen.getByRole("button", { name: "de_nuke" }));
    expect(commands()).toEqual(["changelevel de_nuke"]);
  });

  it("kicks a player, neutralising quotes in the reason", async () => {
    await openDialog("Kick Alice");
    await type(screen.getByLabelText("Reason"), 'said "gg"');
    await fireEvent.click(screen.getByRole("button", { name: "Kick" }));
    expect(commands()).toEqual([`kickid 2 "said 'gg'"`]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("bans a player for the chosen duration", async () => {
    await openDialog("Ban Alice");
    await fireEvent.click(screen.getByRole("button", { name: "1h" }));
    await fireEvent.click(screen.getByRole("button", { name: "Ban" }));
    expect(commands()).toEqual(["banid 60 STEAM_1:0:1", 'kickid 2 "Banned for 60 minutes"']);
  });

  it("never turns an empty duration into a permanent ban", async () => {
    await openDialog("Ban Alice");
    await type(screen.getByLabelText("Duration (minutes)"), "");
    await fireEvent.click(screen.getByRole("button", { name: "Ban" }));
    expect(commands()[0]).toBe("banid 30 STEAM_1:0:1");
  });

  it("does nothing when a dialog is cancelled", async () => {
    await openDialog("Ban Alice");
    await fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(commands()).toEqual([]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
