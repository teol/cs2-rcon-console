/** Placeholder replaced by the value the user enters before running a command. */
export const VALUE_PLACEHOLDER = "{value}";

/** A command of the library: one or more console commands, run in order. */
export interface LibraryCommand {
  id: string;
  label: string;
  lines: string[];
  /** Group the command belongs to, see `builtinGroups`. */
  group: string;
  /** Value suggested in the field of a command that takes one. */
  defaultValue?: string;
  /** Ask before running it. */
  confirm?: boolean;
  /** Added by the user. */
  custom?: boolean;
}

export interface CommandGroup {
  id: string;
  label: string;
  commands: LibraryCommand[];
}

/** Group holding the commands the user added. */
export const CUSTOM_GROUP = { id: "custom", label: "My commands" };

type BuiltinCommand = Omit<LibraryCommand, "id" | "group" | "lines"> & { id: string; line: string };

function group(id: string, label: string, commands: BuiltinCommand[]): CommandGroup {
  return {
    id,
    label,
    commands: commands.map(({ id: commandId, line, ...rest }) => ({
      ...rest,
      id: `${id}:${commandId}`,
      group: id,
      lines: [line],
    })),
  };
}

export const builtinGroups: CommandGroup[] = [
  group("match", "Match", [
    { id: "pause", label: "Pause match", line: "mp_pause_match" },
    { id: "unpause", label: "Resume match", line: "mp_unpause_match" },
    { id: "restart", label: "Restart game", line: "mp_restartgame 1", confirm: true },
    { id: "warmup-start", label: "Start warmup", line: "mp_warmup_start" },
    { id: "warmup-end", label: "End warmup", line: "mp_warmup_end" },
    { id: "warmup-hold", label: "Hold warmup timer", line: "mp_warmup_pausetimer 1" },
    { id: "warmup-release", label: "Release warmup timer", line: "mp_warmup_pausetimer 0" },
    { id: "swap", label: "Swap teams", line: "mp_swapteams" },
    { id: "scramble", label: "Scramble teams", line: "mp_scrambleteams" },
    {
      id: "max-rounds",
      label: "Rounds in a match",
      line: "mp_maxrounds {value}",
      defaultValue: "24",
    },
    { id: "overtime-on", label: "Turn overtime on", line: "mp_overtime_enable 1" },
    { id: "overtime-off", label: "Turn overtime off", line: "mp_overtime_enable 0" },
  ]),
  group("rounds", "Round settings", [
    {
      id: "round-time",
      label: "Round time, minutes",
      line: "mp_roundtime_defuse {value}",
      defaultValue: "1.92",
    },
    {
      id: "freeze-time",
      label: "Freeze time, seconds",
      line: "mp_freezetime {value}",
      defaultValue: "15",
    },
    { id: "buy-time", label: "Buy time, seconds", line: "mp_buytime {value}", defaultValue: "20" },
    {
      id: "start-money",
      label: "Starting money",
      line: "mp_startmoney {value}",
      defaultValue: "800",
    },
    { id: "max-money", label: "Maximum money", line: "mp_maxmoney {value}", defaultValue: "16000" },
    { id: "headshots-on", label: "Headshots only on", line: "mp_damage_headshot_only 1" },
    { id: "headshots-off", label: "Headshots only off", line: "mp_damage_headshot_only 0" },
  ]),
  group("bots", "Bots", [
    { id: "add-t", label: "Add a T bot", line: "bot_add_t" },
    { id: "add-ct", label: "Add a CT bot", line: "bot_add_ct" },
    { id: "kick", label: "Kick all bots", line: "bot_kick" },
    { id: "quota", label: "Number of bots", line: "bot_quota {value}", defaultValue: "10" },
    {
      id: "difficulty",
      label: "Bot difficulty, 0 to 3",
      line: "bot_difficulty {value}",
      defaultValue: "2",
    },
  ]),
  group("server", "Server", [
    { id: "say", label: "Message to everyone", line: "say {value}", defaultValue: "" },
    { id: "status", label: "Status", line: "status" },
    { id: "maps", label: "Installed maps", line: "maps *" },
    { id: "cheats-on", label: "Cheats on", line: "sv_cheats 1" },
    { id: "cheats-off", label: "Cheats off", line: "sv_cheats 0" },
  ]),
];

/** Active Duty and other official maps, offered in the map picker. */
export const maps = [
  "de_ancient",
  "de_anubis",
  "de_dust2",
  "de_inferno",
  "de_mirage",
  "de_nuke",
  "de_overpass",
  "de_train",
  "de_vertigo",
];

export function takesValue(command: Pick<LibraryCommand, "lines">): boolean {
  return command.lines.some((line) => line.includes(VALUE_PLACEHOLDER));
}

/**
 * The console commands to send. The value stays on one line, so that it
 * cannot add commands of its own.
 */
export function resolveLines(command: Pick<LibraryCommand, "lines">, value = ""): string[] {
  const oneLine = value.replace(/\s*[\r\n;]+\s*/g, " ").trim();
  return command.lines
    .map((line) => line.replaceAll(VALUE_PLACEHOLDER, oneLine).trim())
    .filter((line) => line !== "");
}

/** What the library shows under a command's name. */
export function describeLines(command: Pick<LibraryCommand, "lines">): string {
  if (command.lines.length > 1) return `${command.lines.length} commands`;
  return command.lines[0].replace(` ${VALUE_PLACEHOLDER}`, "").replace(VALUE_PLACEHOLDER, "");
}
