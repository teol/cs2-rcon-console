import type { ServerInfo, PlayerInfo } from "@cs2-rcon/shared";

export type { ServerInfo, PlayerInfo };

/**
 * Parse the output of the `status` RCON command.
 *
 * CS2 lists players between two markers, without SteamID. Bots have `BOT` in
 * place of the connection time, and no address:
 * ```
 * ---------players--------
 *   id     time ping loss      state   rate adr name
 *    0      BOT    0    0     active      0 'Shaur'
 *   12    05:32   23    0     active 786432 192.168.1.50:27005 'Ariel'
 * #end
 * ```
 *
 * Older Source games list them with a SteamID:
 * ```
 * # userid name uniqueid connected ping loss state rate adr
 * #  2 "Player1" STEAM_1:0:12345678 04:23 45 0 active 786432 1.2.3.4:27005
 * ```
 *
 * The header lines (hostname, version, map...) come from the older format.
 * A2S queries are preferred for them.
 */
export function parseStatus(raw: string): {
  server: Partial<ServerInfo>;
  players: PlayerInfo[];
} {
  const server: Partial<ServerInfo> = {};
  const players: PlayerInfo[] = [];

  const lines = raw.split("\n");
  let inPlayerSection = false;

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith("---------players")) {
      inPlayerSection = true;
      continue;
    }
    if (trimmed.startsWith("#end")) {
      inPlayerSection = false;
      continue;
    }
    if (inPlayerSection) {
      const player = parseCs2PlayerRow(trimmed);
      if (player) players.push(player);
      continue;
    }

    // hostname: MyServer
    const hostnameMatch = trimmed.match(/^hostname:\s*(.+)/);
    if (hostnameMatch) {
      server.hostname = hostnameMatch[1].trim();
      continue;
    }

    // version : 1.40.1.0/13994 ... secure
    const versionMatch = trimmed.match(/^version\s*:\s*(.+)/);
    if (versionMatch) {
      const ver = versionMatch[1].trim();
      server.version = ver.split(/[\s/]/)[0];
      server.secure = /\bsecure\b/i.test(ver) && !/\binsecure\b/i.test(ver);
      continue;
    }

    // map     : de_dust2
    const mapMatch = trimmed.match(/^map\s*:\s*(\S+)/);
    if (mapMatch) {
      server.map = mapMatch[1];
      continue;
    }

    // type    :  community dedicated
    const typeMatch = trimmed.match(/^type\s*:\s*(.+)/);
    if (typeMatch) {
      server.type = typeMatch[1].trim();
      continue;
    }

    // players : 8 humans, 0 bots (10/0 max) (not hibernating)
    const playersMatch = trimmed.match(/^players\s*:\s*(\d+)\s*humans?,\s*(\d+)\s*bots?\s*\((\d+)/);
    if (playersMatch) {
      server.players = parseInt(playersMatch[1], 10);
      server.bots = parseInt(playersMatch[2], 10);
      server.maxPlayers = parseInt(playersMatch[3], 10);
      continue;
    }

    // Player lines with a SteamID, with or without a slot number:
    // # 2 1 "Player1" STEAM_1:0:12345678 04:23 45 0 active 786432 1.2.3.4:27005
    // #  2 "Player1" STEAM_0:0:12345 01:23:45 12 0 active 196608
    const playerMatch = trimmed.match(
      /^#\s*(\d+)\s+(?:\d+\s+)?"(.+?)"\s+(STEAM_\S+|\[U:\d+:\d+\])\s+(\S+)\s+(\d+)\s+(\d+)\s+(\w+)/,
    );
    if (playerMatch) {
      players.push({
        userid: parseInt(playerMatch[1], 10),
        name: playerMatch[2],
        steamId: playerMatch[3],
        bot: false,
        connected: playerMatch[4],
        ping: parseInt(playerMatch[5], 10),
        loss: parseInt(playerMatch[6], 10),
        state: playerMatch[7],
      });
    }
  }

  return { server, players };
}

/** `userid time ping loss state rate [address] 'name'`: the name may contain quotes. */
const CS2_PLAYER_ROW = /^(\d+)\s+(\S+)\s+(\d+)\s+(\d+)\s+(\S+)\s+\d+\s+(?:\S+\s+)?'(.*)'$/;

function parseCs2PlayerRow(row: string): PlayerInfo | null {
  const match = row.match(CS2_PLAYER_ROW);
  if (!match) return null;
  const [, userid, time, ping, loss, state, name] = match;
  const bot = time === "BOT";
  return {
    userid: parseInt(userid, 10),
    name,
    steamId: "",
    bot,
    connected: bot ? "" : time,
    ping: parseInt(ping, 10),
    loss: parseInt(loss, 10),
    state,
  };
}

/**
 * Parse the output of the CS2 `stats` RCON command.
 *
 * The parser reads the header line to discover column positions for "CPU"
 * and "FPS", then extracts the corresponding values from the first data
 * line.  This makes it resilient to column reordering or the addition of
 * new columns in future game updates.
 *
 * Example output:
 * ```
 * CPU    NetIn   NetOut    Uptime  Maps   FPS   Players  Svms    +-ms   ~tick
 * 10.0    0.0     0.0       1      1   128.00     2      1.00   0.10   0.00
 * ```
 */
export function parseStats(raw: string): { fps: number; cpu: number } {
  const lines = raw.split("\n").filter((l) => l.trim());
  if (lines.length < 2) return { fps: 0, cpu: 0 };

  // Find the header line — the one containing a "CPU" or "FPS" label
  const headerIdx = lines.findIndex((l) => /\bCPU\b/i.test(l) || /\bFPS\b/i.test(l));
  if (headerIdx === -1 || headerIdx >= lines.length - 1) return { fps: 0, cpu: 0 };

  // Split header into column names and locate the ones we care about
  const headers = lines[headerIdx].trim().split(/\s+/);
  const cpuCol = headers.findIndex((h) => h.toUpperCase() === "CPU");
  const fpsCol = headers.findIndex((h) => h.toUpperCase() === "FPS");
  if (cpuCol === -1 && fpsCol === -1) return { fps: 0, cpu: 0 };

  // The data line is the next non-empty line after the header
  const values = lines[headerIdx + 1].trim().split(/\s+/);

  const cpu = cpuCol !== -1 && cpuCol < values.length ? parseFloat(values[cpuCol]) : 0;
  const fps = fpsCol !== -1 && fpsCol < values.length ? parseFloat(values[fpsCol]) : 0;

  return {
    cpu: isNaN(cpu) ? 0 : cpu,
    fps: isNaN(fps) ? 0 : fps,
  };
}
