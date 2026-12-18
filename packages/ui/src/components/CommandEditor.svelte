<script lang="ts" module>
  import type { LibraryCommand } from "../lib/commands";

  /** A new command (`null` id), or the one to change. */
  export type EditedCommand = { id: null } | { id: string; command: LibraryCommand };
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import type { CommandLibrary } from "../lib/command-library.svelte";
  import { VALUE_PLACEHOLDER } from "../lib/commands";

  type Props = EditedCommand & { library: CommandLibrary; onClose: () => void };

  let props: Props = $props();
  // svelte-ignore state_referenced_locally
  const { library, id, onClose } = props;
  // svelte-ignore state_referenced_locally
  const existing = props.id === null ? undefined : props.command;

  let element: HTMLDialogElement;
  let label = $state(existing?.label ?? "");
  let text = $state(existing?.lines.join("\n") ?? "");
  let confirm = $state(existing?.confirm ?? false);
  let pinned = $state(id === null || library.isPinned(id));

  const lines = $derived(text.split("\n").filter((line) => line.trim() !== ""));

  onMount(() => element.showModal());

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (lines.length === 0) return;
    library.save({ label, lines, confirm, pinned }, id ?? undefined);
    element.close();
  }

  function remove() {
    if (id) library.remove(id);
    element.close();
  }
</script>

<dialog
  class="dialog"
  closedby="any"
  aria-labelledby="editorTitle"
  bind:this={element}
  onclose={onClose}
>
  <form onsubmit={handleSubmit}>
    <div class="dialog-header">
      <h2 class="dialog-title" id="editorTitle">{id ? "Change command" : "New command"}</h2>
    </div>
    <div class="dialog-body">
      <div>
        <label class="label" for="commandName">Name</label>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          id="commandName"
          class="field"
          placeholder="Practice mode"
          autocomplete="off"
          bind:value={label}
          autofocus
        />
      </div>
      <div>
        <label class="label" for="commandLines">Commands to run</label>
        <textarea
          id="commandLines"
          class="field mono"
          rows="5"
          spellcheck="false"
          placeholder={"sv_cheats 1\nmp_roundtime_defuse 60\nmp_restartgame 1"}
          aria-describedby="commandLinesHint"
          bind:value={text}></textarea>
        <p id="commandLinesHint" class="hint">
          One per line, run in this order. To type a value each time, write
          <span class="mono">{VALUE_PLACEHOLDER}</span> where it goes, as in
          <span class="mono">mp_maxrounds {VALUE_PLACEHOLDER}</span>.
        </p>
      </div>
      <label class="checkbox">
        <input type="checkbox" bind:checked={pinned} />Pin it to the top
      </label>
      <label class="checkbox">
        <input type="checkbox" bind:checked={confirm} />Ask me before running it
      </label>
    </div>
    <div class="dialog-actions">
      {#if id}
        <button class="btn btn-quiet delete" type="button" onclick={remove}>Delete</button>
      {/if}
      <button class="btn" type="button" onclick={() => element.close()}>Cancel</button>
      <button class="btn btn-primary" type="submit" disabled={lines.length === 0}>
        Save command
      </button>
    </div>
  </form>
</dialog>

<style>
  .dialog {
    width: 480px;
  }

  textarea {
    font-size: 13px;
    line-height: 1.6;
  }

  .hint {
    margin-top: 4px;
  }

  .delete {
    margin-right: auto;
    color: var(--danger-text);
  }
</style>
