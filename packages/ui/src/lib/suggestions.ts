import { VALUE_PLACEHOLDER, type LibraryCommand } from "./commands";
import { serverCommands } from "./server-commands";

export interface Suggestion {
  /** What the command line holds once the suggestion is picked. */
  text: string;
  detail: string;
}

export interface SuggestionGroup {
  label: string;
  items: Suggestion[];
}

const MIN_LENGTH = 2;
const MAX_LIBRARY = 4;
const MAX_SERVER = 5;
const MAX_HISTORY = 3;

/** Commands that complete what is being typed, from the library, the server and the history. */
export function suggest(
  input: string,
  library: LibraryCommand[],
  history: string[],
): SuggestionGroup[] {
  const typed = input.trimStart();
  const query = typed.toLowerCase();
  if (query.length < MIN_LENGTH) return [];

  const fromLibrary: Suggestion[] = [];
  for (const command of library) {
    if (command.lines.length !== 1 || fromLibrary.length === MAX_LIBRARY) continue;
    const [line] = command.lines;
    if (!line.toLowerCase().startsWith(query) && !command.label.toLowerCase().includes(query)) {
      continue;
    }
    const text = line.includes(VALUE_PLACEHOLDER)
      ? line.slice(0, line.indexOf(VALUE_PLACEHOLDER))
      : line;
    if (text.trim().toLowerCase() === query.trim()) continue;
    fromLibrary.push({ text, detail: command.label });
  }

  const offered = new Set(fromLibrary.map(({ text }) => text.trim().split(" ")[0]));
  const fromServer: Suggestion[] = query.includes(" ")
    ? []
    : Object.entries(serverCommands)
        .filter(([name]) => name.startsWith(query) && name !== query && !offered.has(name))
        .slice(0, MAX_SERVER)
        .map(([name, detail]) => ({ text: `${name} `, detail }));

  const fromHistory: Suggestion[] = [...new Set(history)]
    .filter((command) => command.toLowerCase().startsWith(query) && command !== typed)
    .slice(0, MAX_HISTORY)
    .map((command) => ({ text: command, detail: "" }));

  return [
    { label: "Library", items: fromLibrary },
    { label: "Server commands", items: fromServer },
    { label: "Run before", items: fromHistory },
  ].filter((group) => group.items.length > 0);
}
