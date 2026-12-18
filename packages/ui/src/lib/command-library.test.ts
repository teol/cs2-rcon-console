import { beforeEach, describe, expect, it } from "vitest";
import { CommandLibrary } from "./command-library.svelte";

describe("CommandLibrary", () => {
  beforeEach(() => localStorage.clear());

  it("pins the usual match commands at first", () => {
    const library = new CommandLibrary();
    expect(library.pinned.map((command) => command.label)).toEqual([
      "Pause match",
      "Resume match",
      "Restart game",
      "End warmup",
    ]);
  });

  it("keeps custom commands, pins and folded groups", () => {
    const library = new CommandLibrary();
    const id = library.save({ label: " ", lines: [" a ", "", "b"], confirm: true, pinned: true });
    library.togglePin("match:pause");
    library.toggleGroup("rounds");

    const reloaded = new CommandLibrary();
    expect(reloaded.custom).toEqual([
      { id, label: "2 commands", lines: ["a", "b"], confirm: true },
    ]);
    expect(reloaded.pinned.map((command) => command.id)).toContain(id);
    expect(reloaded.isPinned("match:pause")).toBe(false);
    expect(reloaded.isOpen("rounds")).toBe(false);
  });

  it("changes and removes a custom command", () => {
    const library = new CommandLibrary();
    const id = library.save({ label: "One", lines: ["a"], confirm: false, pinned: true });
    library.save({ label: "Two", lines: ["b"], confirm: false, pinned: false }, id);
    expect(library.custom).toEqual([{ id, label: "Two", lines: ["b"], confirm: false }]);
    expect(library.isPinned(id)).toBe(false);

    library.togglePin(id);
    library.remove(id);
    expect(library.custom).toEqual([]);
    expect(library.pinnedIds).not.toContain(id);
  });

  it("searches names, commands and maps", () => {
    const library = new CommandLibrary();
    library.query = "FREEZE";
    expect(library.matches?.commands.map((command) => command.id)).toEqual(["rounds:freeze-time"]);
    library.query = "nuke";
    expect(library.matches).toEqual({ commands: [], maps: ["de_nuke"] });
    library.query = " ";
    expect(library.matches).toBeNull();
  });
});
