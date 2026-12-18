import type { PlayerInfo } from "@cs2-rcon/shared";

/** Durations offered when banning, in minutes; 0 bans for ever. */
export const BAN_DURATIONS = [15, 60, 1440, 10080, 0];
export const DEFAULT_BAN_MINUTES = 60;

const UNITS = [
  { minutes: 10080, name: "week" },
  { minutes: 1440, name: "day" },
  { minutes: 60, name: "hour" },
  { minutes: 1, name: "minute" },
];

/** "for 2 days", "for 90 minutes", "permanently". */
export function formatBanDuration(minutes: number): string {
  if (minutes === 0) return "permanently";
  const unit = UNITS.find((unit) => minutes % unit.minutes === 0)!;
  const count = minutes / unit.minutes;
  return `for ${count} ${unit.name}${count === 1 ? "" : "s"}`;
}

/** Short label of a duration button: "15 min", "1 hour", "Permanent". */
export function banDurationLabel(minutes: number): string {
  if (minutes === 0) return "Permanent";
  if (minutes < 60) return `${minutes} min`;
  return formatBanDuration(minutes).replace("for ", "");
}

/** The message shown to the player, which must not end the quoted argument. */
function quoted(text: string): string {
  return `"${text.trim().replace(/"/g, "'")}"`;
}

export function kickCommand(player: PlayerInfo, reason: string): string {
  return `kickid ${player.userid} ${quoted(reason.trim() || "Kicked by admin")}`;
}

/**
 * Bans the SteamID, or the userid when CS2 does not show it, then removes the
 * player, who would otherwise stay until leaving.
 */
export function banCommands(player: PlayerInfo, minutes: number, reason: string): string[] {
  const whole = Math.max(0, Math.trunc(minutes));
  const message = `Banned ${formatBanDuration(whole)}${reason.trim() ? `: ${reason.trim()}` : ""}`;
  return [
    `banid ${whole} ${player.steamId || player.userid}`,
    `kickid ${player.userid} ${quoted(message)}`,
  ];
}
