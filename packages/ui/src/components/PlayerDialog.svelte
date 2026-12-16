<script lang="ts" module>
  export type PlayerAction = "kick" | "ban";
</script>

<script lang="ts">
  import type { PlayerInfo } from "@cs2-rcon/shared";
  import { onMount } from "svelte";

  interface Props {
    action: PlayerAction;
    player: PlayerInfo;
    onCommand: (command: string) => void;
    onClose: () => void;
  }

  let { action, player, onCommand, onClose }: Props = $props();

  const DEFAULT_BAN_MINUTES = 30;
  const BAN_DURATIONS = [
    { minutes: 5, label: "5m" },
    { minutes: 15, label: "15m" },
    { minutes: 30, label: "30m" },
    { minutes: 60, label: "1h" },
    { minutes: 1440, label: "24h" },
    { minutes: 0, label: "Perm" },
  ];

  let element: HTMLDialogElement;
  let reason = $state("");
  let banMinutes = $state<number | null>(DEFAULT_BAN_MINUTES);

  const verb = $derived(action === "kick" ? "Kick" : "Ban");

  onMount(() => element.showModal());

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (action === "kick") {
      const text = (reason.trim() || "Kicked by admin").replace(/"/g, "'");
      onCommand(`kickid ${player.userid} "${text}"`);
    } else {
      const valid = banMinutes !== null && banMinutes >= 0;
      const minutes = valid ? Math.trunc(banMinutes!) : DEFAULT_BAN_MINUTES;
      const duration = minutes === 0 ? "permanently" : `for ${minutes} minutes`;
      onCommand(`banid ${minutes} ${player.steamId}`);
      onCommand(`kickid ${player.userid} "Banned ${duration}"`);
    }
    element.close();
  }
</script>

<!-- Native dialog: Escape, focus trapping and the backdrop come for free -->
<dialog
  class="dialog"
  closedby="any"
  aria-labelledby="dialogTitle"
  bind:this={element}
  onclose={onClose}
>
  <form onsubmit={handleSubmit}>
    <div class="dialog-header">
      <span class="dialog-title" id="dialogTitle">{verb} Player</span>
      <button class="dialog-close" type="button" aria-label="Close" onclick={() => element.close()}>
        &times;
      </button>
    </div>

    <div class="dialog-body">
      <div class="dialog-player-info">
        <span class="dialog-player-name">{player.name}</span>
        <span class="dialog-player-steam">{player.steamId}</span>
      </div>

      {#if action === "kick"}
        <div class="dialog-field">
          <label for="kickReason">Reason</label>
          <!-- svelte-ignore a11y_autofocus -->
          <input
            id="kickReason"
            type="text"
            placeholder="Kicked by admin"
            bind:value={reason}
            autofocus
          />
        </div>
      {:else}
        <div class="dialog-field">
          <label for="banMinutes">Duration (minutes)</label>
          <div class="ban-duration-options">
            {#each BAN_DURATIONS as { minutes, label } (minutes)}
              <button
                type="button"
                class={[
                  "ban-duration-btn",
                  { active: banMinutes === minutes, "btn-perm": minutes === 0 },
                ]}
                onclick={() => (banMinutes = minutes)}
              >
                {label}
              </button>
            {/each}
          </div>
          <input
            id="banMinutes"
            type="number"
            min="0"
            placeholder={String(DEFAULT_BAN_MINUTES)}
            bind:value={banMinutes}
          />
        </div>
      {/if}
    </div>

    <div class="dialog-actions">
      <button class="btn btn-dialog-cancel" type="button" onclick={() => element.close()}>
        Cancel
      </button>
      <button class={["btn btn-dialog-confirm", { "btn-danger": action === "ban" }]} type="submit">
        {verb}
      </button>
    </div>
  </form>
</dialog>
