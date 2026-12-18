<script lang="ts" module>
  export interface Confirmation {
    title: string;
    /** Commands about to run, shown as they will be sent. */
    commands: string[];
    note?: string;
    confirmLabel: string;
    onConfirm: () => void;
  }
</script>

<script lang="ts">
  import { onMount } from "svelte";

  let {
    title,
    commands,
    note,
    confirmLabel,
    onConfirm,
    onClose,
  }: Confirmation & { onClose: () => void } = $props();

  let element: HTMLDialogElement;

  onMount(() => element.showModal());

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    onConfirm();
    element.close();
  }
</script>

<dialog
  class="dialog"
  closedby="any"
  aria-labelledby="confirmTitle"
  bind:this={element}
  onclose={onClose}
>
  <form onsubmit={handleSubmit}>
    <div class="dialog-header">
      <h2 class="dialog-title" id="confirmTitle">{title}</h2>
    </div>
    <div class="dialog-body">
      {#if note}<p class="muted">{note}</p>{/if}
      <pre class="commands mono">{commands.join("\n")}</pre>
    </div>
    <div class="dialog-actions">
      <button class="btn" type="button" onclick={() => element.close()}>Cancel</button>
      <!-- svelte-ignore a11y_autofocus -->
      <button class="btn btn-primary" type="submit" autofocus>{confirmLabel}</button>
    </div>
  </form>
</dialog>

<style>
  .commands {
    padding: 10px 12px;
    border-radius: var(--radius);
    background: var(--well);
    font-size: 13px;
    white-space: pre-wrap;
    word-break: break-word;
  }
</style>
