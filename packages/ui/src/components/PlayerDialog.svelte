<script lang="ts" module>
  export type PlayerAction = "kick" | "ban";
</script>

<script lang="ts">
  import type { PlayerInfo } from "@cs2-rcon/shared";
  import { onMount } from "svelte";
  import {
    BAN_DURATIONS,
    banCommands,
    banDurationLabel,
    DEFAULT_BAN_MINUTES,
    formatBanDuration,
    kickCommand,
  } from "../lib/moderation";

  interface Props {
    action: PlayerAction;
    player: PlayerInfo;
    onCommand: (command: string) => void;
    onClose: () => void;
  }

  let { action, player, onCommand, onClose }: Props = $props();

  let element: HTMLDialogElement;
  let reason = $state("");
  let minutes = $state(DEFAULT_BAN_MINUTES);
  /** Text of the custom duration field, empty when a preset is chosen. */
  let customMinutes = $state("");

  const custom = $derived(Number.parseInt(customMinutes, 10));
  const banMinutes = $derived(customMinutes.trim() && custom >= 0 ? custom : minutes);
  const customInvalid = $derived(customMinutes.trim() !== "" && !(custom >= 0));
  const commands = $derived(
    action === "kick" ? [kickCommand(player, reason)] : banCommands(player, banMinutes, reason),
  );
  const confirmLabel = $derived(
    action === "kick"
      ? "Kick"
      : banMinutes === 0
        ? "Ban permanently"
        : `Ban ${formatBanDuration(banMinutes)}`,
  );

  onMount(() => element.showModal());

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (customInvalid) return;
    for (const command of commands) onCommand(command);
    element.close();
  }
</script>

<!-- Native dialog: Escape, focus trapping and the backdrop come for free -->
<dialog
  class="dialog"
  closedby="any"
  aria-labelledby="playerDialogTitle"
  bind:this={element}
  onclose={onClose}
>
  <form onsubmit={handleSubmit}>
    <div class="dialog-header">
      <div class="heading">
        <h2 class="dialog-title" id="playerDialogTitle">
          {action === "kick" ? "Kick" : "Ban"}
          {player.name}
        </h2>
        <p class="player mono">
          {player.steamId ? `${player.steamId}, on` : "On"} the server for {player.connected}
        </p>
      </div>
    </div>

    <div class="dialog-body">
      {#if action === "ban"}
        <fieldset>
          <legend class="label">Duration</legend>
          <div class="durations">
            {#each BAN_DURATIONS as duration (duration)}
              <button
                type="button"
                class={["duration", { selected: !customMinutes.trim() && minutes === duration }]}
                aria-pressed={!customMinutes.trim() && minutes === duration}
                onclick={() => {
                  minutes = duration;
                  customMinutes = "";
                }}
              >
                {banDurationLabel(duration)}
              </button>
            {/each}
          </div>
          <div class="custom">
            <label for="banMinutes">Or a number of minutes</label>
            <input
              id="banMinutes"
              class="field mono"
              inputmode="numeric"
              placeholder="90"
              aria-invalid={customInvalid}
              bind:value={customMinutes}
            />
          </div>
        </fieldset>
      {/if}

      <div>
        <label class="label" for="playerReason">
          Reason <span class="optional">shown to the player</span>
        </label>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          id="playerReason"
          class="field"
          autocomplete="off"
          placeholder={action === "kick" ? "Kicked by admin" : "Optional"}
          bind:value={reason}
          autofocus
        />
      </div>

      <div>
        <p class="hint">Commands that will run</p>
        <pre class="preview mono">{commands.join("\n")}</pre>
      </div>
    </div>

    <div class="dialog-actions">
      <button class="btn" type="button" onclick={() => element.close()}>Cancel</button>
      <button
        class={["btn", action === "ban" ? "btn-danger" : "btn-primary"]}
        type="submit"
        disabled={customInvalid}
      >
        {confirmLabel}
      </button>
    </div>
  </form>
</dialog>

<style>
  .dialog {
    width: 480px;
  }

  .heading {
    flex: 1;
    min-width: 0;
  }

  .player {
    font-size: 12px;
    color: var(--text-muted);
  }

  fieldset {
    border: none;
  }

  .durations {
    display: flex;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--control-border);
    border-radius: var(--radius);
    background: var(--well);
  }

  .duration {
    flex: 1;
    height: 32px;
    border-radius: 2px;
    font-size: 13px;
    white-space: nowrap;
  }

  .duration:hover {
    background: var(--panel);
  }

  .duration.selected {
    background: var(--chrome);
    font-weight: 700;
  }

  .custom {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 8px;
    font-size: 13px;
    color: var(--text-muted);
  }

  .custom .field {
    width: 90px;
    height: 32px;
  }

  .optional {
    font-weight: 400;
    color: var(--text-muted);
  }

  .preview {
    margin-top: 4px;
    padding: 8px 10px;
    border-radius: var(--radius);
    background: var(--well);
    font-size: 12px;
    white-space: pre-wrap;
    word-break: break-all;
  }
</style>
