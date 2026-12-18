import { describe, expect, it } from "vitest";
import { describeLines, resolveLines } from "./commands";
import { banCommands, banDurationLabel, formatBanDuration, kickCommand } from "./moderation";
import { formatLastConnection, parseAddress } from "./servers";
import { steamProfileUrl } from "./steam";
import { suggest } from "./suggestions";

const PLAYER = {
  userid: 7,
  name: "Bob",
  steamId: "[U:1:22202]",
  connected: "01:00",
  ping: 20,
  loss: 0,
  state: "active",
  bot: false,
};

describe("library commands", () => {
  it("puts the value in every line, on one line", () => {
    const command = { lines: ["say {value}", "mp_maxrounds {value}"] };
    expect(resolveLines(command, " gg; quit\nnow ")).toEqual([
      "say gg quit now",
      "mp_maxrounds gg quit now",
    ]);
  });

  it("describes a command by its line, or by how many it runs", () => {
    expect(describeLines({ lines: ["mp_freezetime {value}"] })).toBe("mp_freezetime");
    expect(describeLines({ lines: ["a", "b"] })).toBe("2 commands");
  });
});

describe("moderation", () => {
  it("words durations", () => {
    expect(formatBanDuration(0)).toBe("permanently");
    expect(formatBanDuration(90)).toBe("for 90 minutes");
    expect(formatBanDuration(2880)).toBe("for 2 days");
    expect(banDurationLabel(15)).toBe("15 min");
    expect(banDurationLabel(10080)).toBe("1 week");
  });

  it("keeps the reason inside its quotes", () => {
    expect(kickCommand(PLAYER, ' say "hi" ')).toBe(`kickid 7 "say 'hi'"`);
    expect(kickCommand(PLAYER, "")).toBe('kickid 7 "Kicked by admin"');
    expect(banCommands(PLAYER, 60.7, "cheating")).toEqual([
      "banid 60 [U:1:22202]",
      'kickid 7 "Banned for 1 hour: cheating"',
    ]);
  });

  it("bans by userid when the SteamID is unknown, as on CS2", () => {
    expect(banCommands({ ...PLAYER, steamId: "" }, 30, "")).toEqual([
      "banid 30 7",
      'kickid 7 "Banned for 30 minutes"',
    ]);
  });
});

describe("servers", () => {
  it("splits an address typed with its port", () => {
    expect(parseAddress(" 10.0.0.1:27016 ", "")).toEqual({ host: "10.0.0.1", port: "27016" });
    expect(parseAddress("example.net", "")).toEqual({ host: "example.net", port: "27015" });
    expect(parseAddress("::1", "27020")).toEqual({ host: "::1", port: "27020" });
  });

  it("dates the last connection", () => {
    const now = new Date(2026, 11, 18, 15, 0).getTime();
    expect(formatLastConnection(new Date(2026, 11, 18, 14, 2).getTime(), now)).toBe(
      "Today at 14:02",
    );
    expect(formatLastConnection(new Date(2026, 11, 17, 23, 0).getTime(), now)).toBe("Yesterday");
    expect(formatLastConnection(new Date(2026, 11, 12).getTime(), now)).toBe("12 December");
    expect(formatLastConnection(new Date(2025, 10, 3).getTime(), now)).toBe("3 November 2025");
  });
});

describe("steamProfileUrl", () => {
  it("reads both SteamID formats", () => {
    const url = "https://steamcommunity.com/profiles/76561197960287930";
    expect(steamProfileUrl("[U:1:22202]")).toBe(url);
    expect(steamProfileUrl("STEAM_1:0:11101")).toBe(url);
    expect(steamProfileUrl("STEAM_ID_PENDING")).toBeNull();
  });
});

describe("suggest", () => {
  const library = [
    {
      id: "a",
      label: "Round time, minutes",
      group: "rounds",
      lines: ["mp_roundtime_defuse {value}"],
    },
    { id: "b", label: "Practice", group: "custom", lines: ["sv_cheats 1", "mp_restartgame 1"] },
  ];

  it("offers the library, server commands and history", () => {
    const groups = suggest("mp_round", library, ["mp_roundtime_defuse 2", "status"]);
    expect(groups.map((group) => group.label)).toEqual([
      "Library",
      "Server commands",
      "Run before",
    ]);
    expect(groups[0].items).toEqual([
      { text: "mp_roundtime_defuse ", detail: "Round time, minutes" },
    ]);
    expect(groups[1].items.map((item) => item.text)).not.toContain("mp_roundtime_defuse ");
    expect(groups[2].items).toEqual([{ text: "mp_roundtime_defuse 2", detail: "" }]);
  });

  it("waits for two characters", () => {
    expect(suggest("m", library, [])).toEqual([]);
  });
});
