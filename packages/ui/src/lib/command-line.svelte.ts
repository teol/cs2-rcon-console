import type { LibraryCommand } from "./commands";
import { suggest, type Suggestion, type SuggestionGroup } from "./suggestions";

/**
 * What is typed in the console's command line: suggestions while typing,
 * and the history under the arrow keys.
 */
export class CommandLine {
  #history: () => string[];
  #library: () => LibraryCommand[];
  /** Position in the history, -1 when typing a new command. */
  #historyIndex = -1;
  /** What was typed before browsing the history, given back past its end. */
  #draft = "";

  value = $state("");
  /** Suggestions show while the user types, until one is picked or dismissed. */
  suggesting = $state(false);
  /** Index of the highlighted suggestion, -1 for none. */
  highlighted = $state(-1);

  groups: SuggestionGroup[] = $derived.by(() =>
    this.suggesting ? suggest(this.value, this.#library(), this.#history()) : [],
  );
  items: Suggestion[] = $derived(this.groups.flatMap((group) => group.items));

  /** @param history Commands run so far, most recent first. */
  constructor(history: () => string[], library: () => LibraryCommand[]) {
    this.#history = history;
    this.#library = library;
  }

  /** The user typed. */
  input(value: string): void {
    this.value = value;
    this.suggesting = true;
    this.highlighted = -1;
    this.#historyIndex = -1;
  }

  /** Put a command in the line, ready to be completed or run. */
  set(value: string): void {
    this.value = value;
    this.dismiss();
  }

  pick(item: Suggestion): void {
    this.set(item.text);
  }

  dismiss(): void {
    this.suggesting = false;
    this.highlighted = -1;
  }

  /** Returns whether the key was used, in which case its default action must not happen. */
  keydown(key: string): boolean {
    const count = this.items.length;
    if (count > 0) {
      switch (key) {
        case "ArrowDown":
          this.highlighted = (this.highlighted + 1) % count;
          return true;
        case "ArrowUp":
          this.highlighted = this.highlighted <= 0 ? count - 1 : this.highlighted - 1;
          return true;
        case "Tab":
          this.pick(this.items[Math.max(this.highlighted, 0)]);
          return true;
        case "Enter":
          if (this.highlighted < 0) return false;
          this.pick(this.items[this.highlighted]);
          return true;
        case "Escape":
          this.dismiss();
          return true;
      }
      return false;
    }
    if (key === "ArrowUp" || key === "ArrowDown") {
      this.#browseHistory(key === "ArrowUp" ? 1 : -1);
      return true;
    }
    return false;
  }

  /** The command to run, if any. Empties the line. */
  submit(): string | null {
    const command = this.value.trim();
    this.dismiss();
    if (!command) return null;
    this.value = "";
    this.#historyIndex = -1;
    return command;
  }

  #browseHistory(step: 1 | -1): void {
    const history = this.#history();
    // No older command: keep what the user typed
    if (step === 1 && this.#historyIndex >= history.length - 1) return;
    if (step === -1 && this.#historyIndex === -1) return;
    if (this.#historyIndex === -1) this.#draft = this.value;
    this.#historyIndex += step;
    this.value = this.#historyIndex === -1 ? this.#draft : history[this.#historyIndex];
  }
}
