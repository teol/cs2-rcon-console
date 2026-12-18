export const DEFAULT_PORT = "27015";

/**
 * Host and port typed by the user. An address pasted as `host:port` is split,
 * except an IPv6 address, which has colons of its own.
 */
export function parseAddress(address: string, port: string): { host: string; port: string } {
  const trimmed = address.trim();
  const match = /^([^:\s]+):(\d+)$/.exec(trimmed);
  if (match) return { host: match[1], port: match[2] };
  return { host: trimmed, port: port.trim() || DEFAULT_PORT };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const dayAndYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "Today at 14:02", "Yesterday", "12 December", "3 November 2025". */
export function formatLastConnection(date: number, now = Date.now()): string {
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  if (date >= startOfToday) return `Today at ${time.format(date)}`;
  if (date >= startOfToday - DAY_MS) return "Yesterday";
  if (new Date(date).getFullYear() === new Date(now).getFullYear()) return day.format(date);
  return dayAndYear.format(date);
}
