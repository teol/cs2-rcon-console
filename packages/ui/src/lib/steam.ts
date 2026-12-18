/** SteamID64 of the account whose account number is 0. */
const STEAM_ID64_BASE = 76561197960265728n;

/**
 * Link to the Steam profile of a SteamID as `status` prints it, in the
 * `[U:1:22202]` or `STEAM_1:0:11101` format. `null` when it has no account number, as with `STEAM_ID_PENDING`.
 */
export function steamProfileUrl(steamId: string): string | null {
  let accountId: bigint;
  const steam3 = /^\[U:1:(\d+)\]$/.exec(steamId);
  const steam2 = /^STEAM_[0-5]:([01]):(\d+)$/.exec(steamId);
  if (steam3) accountId = BigInt(steam3[1]);
  else if (steam2) accountId = BigInt(steam2[2]) * 2n + BigInt(steam2[1]);
  else return null;
  return `https://steamcommunity.com/profiles/${STEAM_ID64_BASE + accountId}`;
}
