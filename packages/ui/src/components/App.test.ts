import { fireEvent, render, screen, within } from "@testing-library/svelte";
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
  bot: false,
};
const CS2_PLAYER = { ...PLAYER, userid: 12, name: "Ariel", steamId: "" };
const BOT = { ...PLAYER, userid: 0, name: "Shaur", steamId: "", bot: true, connected: "" };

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

  const commandInput = () => screen.getByLabelText<HTMLInputElement>("RCON command");

  async function press(element: HTMLElement, ...keys: string[]) {
    for (const key of keys) await fireEvent.keyDown(element, { key });
  }

  async function openPlayerAction(action: "Kick..." | "Ban...") {
    await fireEvent.click(screen.getByRole("button", { name: "Actions for Alice" }));
    await fireEvent.click(screen.getByRole("button", { name: action }));
  }

  describe("command line", () => {
    it("sends the typed command and browses history with the arrows", async () => {
      const input = commandInput();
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
        await press(input, key);
        values.push(input.value);
      }
      expect(values).toEqual(["stats", "status", "status", "stats", ""]);
    });

    it("gives back the typed text after browsing the history", async () => {
      const input = commandInput();
      await type(input, "kick bob");
      await fireEvent.submit(input.form!);
      await type(input, "kick alice");
      await press(input, "ArrowUp");
      expect(input.value).toBe("kick bob");
      await press(input, "ArrowDown");
      expect(input.value).toBe("kick alice");
    });

    it("suggests commands while typing", async () => {
      const input = commandInput();
      await type(input, "sv_che");
      const options = screen.getAllByRole("option").map((option) => option.textContent);
      expect(options[0]).toContain("sv_cheats 1");

      await press(input, "ArrowDown", "Enter");
      expect(input.value).toBe("sv_cheats 1");
      expect(screen.queryByRole("listbox")).toBeNull();
      expect(commands()).toEqual([]);

      await type(input, "mp_warmup_e");
      await press(input, "Tab");
      expect(input.value).toBe("mp_warmup_end");
      await type(input, "mp_warmup_e");
      await press(input, "Escape");
      expect(screen.queryByRole("listbox")).toBeNull();
    });
  });

  describe("command library", () => {
    it("runs a pinned command", async () => {
      await fireEvent.click(screen.getByRole("button", { name: /^Pause match/ }));
      expect(commands()).toEqual(["mp_pause_match"]);
    });

    it("runs a command with the value typed next to it", async () => {
      const field = screen.getByLabelText("Round time, minutes");
      await type(field, "2");
      await fireEvent.submit(field.closest("form")!);
      expect(commands()).toEqual(["mp_roundtime_defuse 2"]);
    });

    it("asks before changing the map", async () => {
      await fireEvent.click(screen.getByRole("button", { name: "de_nuke" }));
      expect(commands()).toEqual([]);
      const dialog = screen.getByRole("dialog");
      await fireEvent.click(within(dialog).getByRole("button", { name: "Change map" }));
      expect(commands()).toEqual(["changelevel de_nuke"]);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("finds commands and maps", async () => {
      await type(screen.getByLabelText("Search commands and maps"), "bot");
      expect(screen.getByRole("button", { name: /^Kick all bots/ })).toBeTruthy();
      expect(screen.queryByRole("button", { name: /^Pause match/ })).toBeNull();
      expect(screen.queryByRole("button", { name: "de_nuke" })).toBeNull();
    });

    it("adds a command, pinned, that runs every line", async () => {
      await fireEvent.click(screen.getByRole("button", { name: "New command" }));
      await type(screen.getByLabelText("Name"), "Practice");
      await type(screen.getByLabelText("Commands to run"), "sv_cheats 1\n\nmp_restartgame 1");
      await fireEvent.click(screen.getByRole("button", { name: "Save command" }));
      expect(screen.queryByRole("dialog")).toBeNull();

      const [pinned] = screen.getAllByRole("button", { name: /^Practice/ });
      await fireEvent.click(pinned);
      expect(commands()).toEqual(["sv_cheats 1", "mp_restartgame 1"]);
    });

    it("unpins a command", async () => {
      await fireEvent.click(screen.getByRole("button", { name: "Unpin Pause match" }));
      expect(screen.queryByRole("button", { name: /^Pause match/ })).toBeNull();
    });
  });

  describe("players", () => {
    it("kicks a player, neutralising quotes in the reason", async () => {
      await openPlayerAction("Kick...");
      await type(screen.getByLabelText(/^Reason/), 'said "gg"');
      await fireEvent.click(screen.getByRole("button", { name: "Kick" }));
      expect(commands()).toEqual([`kickid 2 "said 'gg'"`]);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("bans a player for the chosen duration", async () => {
      await openPlayerAction("Ban...");
      await fireEvent.click(screen.getByRole("button", { name: "1 day" }));
      await fireEvent.click(screen.getByRole("button", { name: "Ban for 1 day" }));
      expect(commands()).toEqual(["banid 1440 STEAM_1:0:1", 'kickid 2 "Banned for 1 day"']);
    });

    it("bans for a typed number of minutes, never for ever by mistake", async () => {
      await openPlayerAction("Ban...");
      const minutes = screen.getByLabelText("Or a number of minutes");
      await type(minutes, "abc");
      expect(screen.getByRole<HTMLButtonElement>("button", { name: /^Ban / }).disabled).toBe(true);
      await type(minutes, "");
      await fireEvent.click(screen.getByRole("button", { name: "Ban for 1 hour" }));
      expect(commands()[0]).toBe("banid 60 STEAM_1:0:1");
    });

    it("bans by userid when the SteamID is unknown, as on CS2", async () => {
      FakeWebSocket.last.receive({ type: "player_list", players: [CS2_PLAYER, BOT] });
      await tick();
      await fireEvent.click(screen.getByRole("button", { name: "Actions for Ariel" }));
      expect(screen.queryByRole("button", { name: "Copy SteamID" })).toBeNull();
      await fireEvent.click(screen.getByRole("button", { name: "Ban..." }));
      expect(screen.getByRole("dialog").textContent).toContain("On the server for 04:23");
      await fireEvent.click(screen.getByRole("button", { name: "Ban for 1 hour" }));
      expect(commands()).toEqual(["banid 60 12", 'kickid 12 "Banned for 1 hour"']);
    });

    it("lists bots without actions, apart from the players", async () => {
      FakeWebSocket.last.receive({ type: "player_list", players: [CS2_PLAYER, BOT] });
      await tick();
      const players = within(screen.getByRole("region", { name: "Players" }));
      const row = players.getByText("Shaur").closest("tr")!;
      expect(row.textContent).toContain("bot");
      expect(row.querySelectorAll("button")).toHaveLength(0);
      expect(players.getByText("1 of –, 1 bot")).toBeTruthy();
    });

    it("does nothing when a dialog is cancelled", async () => {
      await openPlayerAction("Ban...");
      await fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(commands()).toEqual([]);
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  describe("connection", () => {
    it("disconnects", async () => {
      await fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
      expect(FakeWebSocket.last.sent.at(-1)).toEqual({ type: "disconnect" });
    });

    it("connects to a new server, then offers it again", async () => {
      FakeWebSocket.last.receive({ type: "disconnected" });
      await tick();
      await type(screen.getByLabelText("Address"), " 10.0.0.1:27016 ");
      await type(screen.getByLabelText("RCON password"), "secret");
      await fireEvent.click(screen.getByRole("button", { name: "Connect" }));
      expect(FakeWebSocket.last.sent.at(-1)).toEqual({
        type: "connect",
        host: "10.0.0.1",
        port: "27016",
        password: "secret",
      });

      FakeWebSocket.last.receive({ type: "error", message: "Connection failed: refused" });
      await tick();
      expect(screen.getByRole("alert").textContent).toBe("Connection failed: refused");
      expect(screen.getByRole("button", { name: /^10\.0\.0\.1:27016/ })).toBeTruthy();
    });

    it("connects to a known server with its password only", async () => {
      FakeWebSocket.last.receive({ type: "disconnected" });
      await tick();
      await type(screen.getByLabelText("Address"), "10.0.0.1");
      await type(screen.getByLabelText("RCON password"), "secret");
      await fireEvent.click(screen.getByRole("button", { name: "Connect" }));
      FakeWebSocket.last.receive({ type: "connected", message: "Connected" });
      FakeWebSocket.last.receive({
        type: "server_status",
        server: { hostname: "Scrims", map: "de_inferno" },
      });
      FakeWebSocket.last.receive({ type: "disconnected" });
      await tick();

      await fireEvent.click(screen.getByRole("button", { name: /^Scrims/ }));
      await type(screen.getByLabelText("RCON password"), "again");
      await fireEvent.click(screen.getByRole("button", { name: "Connect" }));
      expect(FakeWebSocket.last.sent.at(-1)).toEqual({
        type: "connect",
        host: "10.0.0.1",
        port: "27015",
        password: "again",
      });
    });
  });
});
