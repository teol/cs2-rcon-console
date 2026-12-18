<script lang="ts">
  import type { PlayerInfo } from "@cs2-rcon/shared";
  import { steamProfileUrl } from "../lib/steam";
  import Icon from "./Icon.svelte";
  import PlayerDialog, { type PlayerAction } from "./PlayerDialog.svelte";

  interface Props {
    players: PlayerInfo[];
    maxPlayers: number | undefined;
    onCommand: (command: string) => void;
  }

  let { players, maxPlayers, onCommand }: Props = $props();

  const HIGH_PING = 100;
  const MEDIUM_PING = 60;

  let dialog = $state.raw<{ action: PlayerAction; player: PlayerInfo } | null>(null);
  /** User id of the player whose menu is open. */
  let menuFor = $state<number | null>(null);
  /** Player whose SteamID was copied, or selected for the user to copy. */
  let copy = $state<{ userid: number; done: boolean } | null>(null);

  const humans = $derived(players.filter((player) => !player.bot).length);
  const bots = $derived(players.length - humans);
  const sorted = $derived(
    [...players].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
  );

  function pingClass(ping: number) {
    if (ping > HIGH_PING) return "ping-high";
    if (ping > MEDIUM_PING) return "ping-medium";
    return "";
  }

  function toggleMenu(player: PlayerInfo) {
    menuFor = menuFor === player.userid ? null : player.userid;
    copy = null;
  }

  function closeMenuOnOutsideClick(event: MouseEvent) {
    if (!(event.target as Element).closest?.("[data-player-menu]")) menuFor = null;
  }

  function closeMenuOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || menuFor === null) return;
    const trigger = document.getElementById(`player-menu-button-${menuFor}`);
    menuFor = null;
    trigger?.focus();
  }

  async function copySteamId(player: PlayerInfo) {
    try {
      await navigator.clipboard.writeText(player.steamId);
      copy = { userid: player.userid, done: true };
    } catch {
      // Plain HTTP has no clipboard: select the id for the user to copy
      const id = document.getElementById(`player-steam-id-${player.userid}`);
      if (id) window.getSelection()?.selectAllChildren(id);
      copy = { userid: player.userid, done: false };
    }
  }

  /** Open the menu upwards when the list has no room for it below its button. */
  function placeMenu(menu: HTMLElement) {
    const list = menu.closest(".scroll");
    if (!list) return;
    const room = list.getBoundingClientRect().bottom - menu.getBoundingClientRect().bottom;
    if (room < 0) menu.classList.add("up");
  }

  function open(action: PlayerAction, player: PlayerInfo) {
    menuFor = null;
    dialog = { action, player };
  }
</script>

<svelte:window onclick={closeMenuOnOutsideClick} onkeydown={closeMenuOnEscape} />

<section class="players" aria-labelledby="playersTitle">
  <div class="head">
    <h2 class="title" id="playersTitle">Players</h2>
    <span class="muted">
      {humans} of {maxPlayers ?? "–"}{#if bots}, {bots} bot{bots === 1 ? "" : "s"}{/if}
    </span>
  </div>

  {#if players.length === 0}
    <p class="empty">Nobody is playing right now.</p>
  {:else}
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col" class="number">Ping</th>
            <th scope="col" class="number">Time</th>
            <th scope="col"><span class="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {#each sorted as player (player.userid)}
            {@const profile = steamProfileUrl(player.steamId)}
            <tr class={{ open: menuFor === player.userid }}>
              <th scope="row" class="name" title={player.name}>
                {player.name}
                {#if player.bot}<span class="state">bot</span>
                {:else if player.state !== "active"}<span class="state">{player.state}</span>{/if}
              </th>
              <td class={["number", pingClass(player.ping)]}>{player.ping}</td>
              <td class="number muted">{player.connected}</td>
              <td class="actions" data-player-menu>
                {#if !player.bot}
                  <button
                    class="icon-btn"
                    id={`player-menu-button-${player.userid}`}
                    aria-label={`Actions for ${player.name}`}
                    aria-expanded={menuFor === player.userid}
                    onclick={() => toggleMenu(player)}
                  >
                    <Icon name="more" />
                  </button>
                  {#if menuFor === player.userid}
                    {@const copied = copy?.userid === player.userid ? copy : null}
                    <div class="menu" aria-label={player.name} {@attach placeMenu}>
                      <!-- CS2 does not show SteamIDs in `status` -->
                      {#if player.steamId}
                        <p class="menu-id mono" id={`player-steam-id-${player.userid}`}>
                          {player.steamId}
                        </p>
                        <button class="menu-item" onclick={() => copySteamId(player)}>
                          <Icon name={copied?.done ? "check" : "copy"} />
                          {#if !copied}Copy SteamID{:else if copied.done}SteamID copied{:else}Press
                            Ctrl+C to copy{/if}
                        </button>
                        {#if profile}
                          <a class="menu-item" href={profile} target="_blank" rel="noreferrer">
                            <Icon name="external" />Steam profile
                          </a>
                        {/if}
                        <hr />
                      {/if}
                      <button class="menu-item" onclick={() => open("kick", player)}>
                        Kick...
                      </button>
                      <button class="menu-item danger" onclick={() => open("ban", player)}>
                        Ban...
                      </button>
                    </div>
                  {/if}
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

{#if dialog}
  <PlayerDialog {...dialog} {onCommand} onClose={() => (dialog = null)} />
{/if}

<style>
  .players {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 12px 8px 8px;
  }

  .head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 0 8px 8px;
  }

  .title {
    font-size: 15px;
  }

  .empty {
    padding: 4px 8px;
    color: var(--text-muted);
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
  }

  thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 0 8px 6px;
    background: var(--panel);
    border-bottom: 1px solid var(--line-soft);
    font-size: 12px;
    font-weight: 400;
    color: var(--text-muted);
    text-align: left;
  }

  td,
  .name {
    padding: 4px 8px;
    border-bottom: 1px solid var(--line-soft);
    vertical-align: middle;
  }

  tbody tr:last-child > * {
    border-bottom: none;
  }

  tbody tr:hover,
  tbody tr.open {
    background: var(--chrome);
  }

  tbody tr:hover .muted,
  tbody tr.open .muted {
    color: var(--text-muted-chrome);
  }

  .name {
    max-width: 0;
    width: 100%;
    font-weight: 400;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .state {
    margin-left: 6px;
    font-size: 12px;
    color: var(--text-muted);
  }

  .number {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .ping-medium {
    color: var(--accent);
  }

  .ping-high {
    color: var(--danger-text);
    font-weight: 700;
  }

  tbody tr:hover .ping-medium,
  tbody tr.open .ping-medium {
    color: #d9cc7a;
  }

  tbody tr:hover .ping-high,
  tbody tr.open .ping-high {
    color: #ffbdb3;
  }

  .actions {
    position: relative;
    width: 36px;
    padding: 2px 4px;
  }

  .menu {
    position: absolute;
    right: 4px;
    top: calc(100% - 2px);
    z-index: 5;
    width: 210px;
    padding: 4px;
    border: 1px solid var(--raised);
    border-radius: var(--radius);
    background: var(--panel);
    box-shadow: var(--shadow);
  }

  .menu:global(.up) {
    top: auto;
    bottom: calc(100% - 2px);
  }

  .menu-id {
    padding: 4px 8px 6px;
    font-size: 12px;
    color: var(--text-muted);
    word-break: break-all;
  }

  .menu-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 6px 8px;
    border-radius: var(--radius);
    color: var(--text);
    text-align: left;
    text-decoration: none;
  }

  .menu-item:hover {
    background: var(--chrome);
  }

  .menu-item.danger {
    color: var(--danger-text);
  }

  .menu-item.danger:hover {
    color: #ffbdb3;
  }

  hr {
    margin: 4px 0;
    border: none;
    border-top: 1px solid var(--line-soft);
  }
</style>
