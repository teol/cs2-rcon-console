<script lang="ts">
  import type { PlayerInfo } from "@cs2-rcon/shared";
  import PlayerDialog, { type PlayerAction } from "./PlayerDialog.svelte";

  interface Props {
    players: PlayerInfo[];
    maxPlayers: number;
    onCommand: (command: string) => void;
  }

  let { players, maxPlayers, onCommand }: Props = $props();

  let dialog = $state.raw<{ action: PlayerAction; player: PlayerInfo } | null>(null);

  function pingClass(ping: number) {
    if (ping <= 50) return "ping-good";
    if (ping <= 100) return "ping-medium";
    return "ping-high";
  }
</script>

<div class="player-table-panel">
  <div class="player-table-header">
    <div class="player-table-title">
      <span class="player-table-icon">&#9823;</span>
      Players
      <span class="player-table-count">({players.length}/{maxPlayers})</span>
    </div>
  </div>

  {#if players.length === 0}
    <div class="player-table-empty">No players connected</div>
  {:else}
    <div class="player-table-scroll">
      <table class="player-table">
        <thead>
          <tr>
            <th class="col-id">#</th>
            <th class="col-name">Name</th>
            <th class="col-steam">SteamID</th>
            <th class="col-ping">Ping</th>
            <th class="col-time">Time</th>
            <th class="col-state">State</th>
            <th class="col-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {#each players as player (player.userid)}
            <tr>
              <td class="col-id">{player.userid}</td>
              <td class="col-name" title={player.name}>{player.name}</td>
              <td class="col-steam" title={player.steamId}>
                <span class="steam-id">{player.steamId}</span>
              </td>
              <td class={["col-ping", pingClass(player.ping)]}>{player.ping}ms</td>
              <td class="col-time">{player.connected}</td>
              <td class="col-state">
                <span class={["state-badge", { "state-active": player.state === "active" }]}>
                  {player.state}
                </span>
              </td>
              <td class="col-actions">
                <button
                  class="btn btn-action btn-kick"
                  title={`Kick ${player.name}`}
                  onclick={() => (dialog = { action: "kick", player })}
                >
                  K
                </button>
                <button
                  class="btn btn-action btn-ban"
                  title={`Ban ${player.name}`}
                  onclick={() => (dialog = { action: "ban", player })}
                >
                  B
                </button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

{#if dialog}
  <PlayerDialog {...dialog} {onCommand} onClose={() => (dialog = null)} />
{/if}
