import {
  builtinGroups,
  CUSTOM_GROUP,
  describeLines,
  maps,
  type CommandGroup,
  type LibraryCommand,
} from "./commands";
import { storage, type CustomCommand } from "./storage";

/** What the user fills in to add or change a command. */
export interface CommandDraft {
  label: string;
  lines: string[];
  confirm: boolean;
  pinned: boolean;
}

/** Search results: matching commands, and maps for the map picker. */
export interface LibraryMatches {
  commands: LibraryCommand[];
  maps: string[];
}

function newId(): string {
  // crypto.randomUUID() needs a secure context, which a LAN address is not
  return `custom:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** The commands offered next to the console: built in, pinned and added by the user. */
export class CommandLibrary {
  custom = $state.raw<CustomCommand[]>(storage.customCommands);
  pinnedIds = $state.raw<string[]>(storage.pinnedCommands);
  collapsed = $state.raw<string[]>(storage.collapsedGroups);
  query = $state("");

  groups: CommandGroup[] = $derived([
    ...builtinGroups,
    {
      ...CUSTOM_GROUP,
      commands: this.custom.map((command) => ({
        ...command,
        group: CUSTOM_GROUP.id,
        custom: true,
      })),
    },
  ]);

  all: LibraryCommand[] = $derived(this.groups.flatMap((group) => group.commands));

  /** In the order they were pinned, skipping commands that no longer exist. */
  pinned: LibraryCommand[] = $derived(
    this.pinnedIds.flatMap((id) => this.all.find((command) => command.id === id) ?? []),
  );

  matches: LibraryMatches | null = $derived.by(() => {
    const query = this.query.trim().toLowerCase();
    if (!query) return null;
    return {
      commands: this.all.filter((command) =>
        `${command.label}\n${command.lines.join("\n")}`.toLowerCase().includes(query),
      ),
      maps: maps.filter((map) => map.includes(query)),
    };
  });

  isPinned(id: string): boolean {
    return this.pinnedIds.includes(id);
  }

  togglePin(id: string): void {
    this.#setPinned(id, !this.isPinned(id));
  }

  isOpen(groupId: string): boolean {
    return !this.collapsed.includes(groupId);
  }

  toggleGroup(groupId: string): void {
    this.collapsed = this.isOpen(groupId)
      ? [...this.collapsed, groupId]
      : this.collapsed.filter((id) => id !== groupId);
    storage.collapsedGroups = this.collapsed;
  }

  /** Add a command, or change the one with this id. Returns its id. */
  save(draft: CommandDraft, id?: string): string {
    const lines = draft.lines.map((line) => line.trim()).filter((line) => line !== "");
    const command: CustomCommand = {
      id: id ?? newId(),
      label: draft.label.trim() || describeLines({ lines }),
      lines,
      confirm: draft.confirm,
    };
    this.#setCustom(
      id
        ? this.custom.map((existing) => (existing.id === id ? command : existing))
        : [...this.custom, command],
    );
    this.#setPinned(command.id, draft.pinned);
    return command.id;
  }

  remove(id: string): void {
    this.#setCustom(this.custom.filter((command) => command.id !== id));
    this.#setPinned(id, false);
  }

  #setCustom(commands: CustomCommand[]): void {
    this.custom = commands;
    storage.customCommands = commands;
  }

  #setPinned(id: string, pinned: boolean): void {
    if (pinned === this.isPinned(id)) return;
    this.pinnedIds = pinned ? [...this.pinnedIds, id] : this.pinnedIds.filter((p) => p !== id);
    storage.pinnedCommands = this.pinnedIds;
  }
}
