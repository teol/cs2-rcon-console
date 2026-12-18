<script lang="ts">
  import {
    describeLines,
    takesValue,
    VALUE_PLACEHOLDER,
    type LibraryCommand,
  } from "../lib/commands";
  import Icon from "./Icon.svelte";

  interface Props {
    command: LibraryCommand;
    pinned: boolean;
    onRun: (command: LibraryCommand, value?: string) => void;
    onTogglePin: () => void;
    onEditInConsole: (text: string) => void;
    onEdit: (command: LibraryCommand) => void;
  }

  let { command, pinned, onRun, onTogglePin, onEditInConsole, onEdit }: Props = $props();

  const needsValue = $derived(takesValue(command));
  const summary = $derived(describeLines(command));
  // svelte-ignore state_referenced_locally
  let value = $state(command.defaultValue ?? "");

  function runWithValue(event: SubmitEvent) {
    event.preventDefault();
    if (value.trim()) onRun(command, value);
  }

  function editInConsole() {
    const [first] = command.lines;
    onEditInConsole(first.replace(VALUE_PLACEHOLDER, value.trim()));
  }
</script>

{#snippet text()}
  <span class="name">{command.label}</span>
  <span class="line mono">{summary}</span>
{/snippet}

<li class="row">
  {#if needsValue}
    <form class="value-form" onsubmit={runWithValue}>
      <span class="text">{@render text()}</span>
      <input class="field value mono" aria-label={command.label} placeholder="Value" bind:value />
      <button class="btn set" type="submit" disabled={!value.trim()}>Set</button>
    </form>
  {:else}
    <button class="run" title={`Run ${command.lines.join("; ")}`} onclick={() => onRun(command)}>
      <span class="text">{@render text()}</span>
    </button>
  {/if}

  <div class="actions">
    {#if command.lines.length === 1}
      <button
        class="icon-btn"
        title="Edit in the command line"
        aria-label={`Edit ${command.label} in the command line`}
        onclick={editInConsole}
      >
        <Icon name="insert" />
      </button>
    {/if}
    {#if command.custom}
      <button
        class="icon-btn"
        title="Change this command"
        aria-label={`Change ${command.label}`}
        onclick={() => onEdit(command)}
      >
        <Icon name="edit" />
      </button>
    {/if}
    <button
      class={["icon-btn", { pinned }]}
      title={pinned ? "Unpin" : "Pin to the top"}
      aria-label={pinned ? `Unpin ${command.label}` : `Pin ${command.label}`}
      aria-pressed={pinned}
      onclick={onTogglePin}
    >
      <Icon name="pin" />
    </button>
  </div>
</li>

<style>
  .row {
    position: relative;
    display: flex;
    align-items: center;
    border-radius: var(--radius);
  }

  .row:hover,
  .row:focus-within {
    background: var(--chrome);
  }

  .row:hover .line,
  .row:focus-within .line {
    color: var(--text-muted-chrome);
  }

  .run,
  .value-form {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    text-align: left;
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .name {
    font-size: 14px;
  }

  .line {
    font-size: 12px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .value {
    width: 64px;
    height: 28px;
    padding: 0 6px;
    font-size: 13px;
  }

  .set {
    height: 28px;
    padding: 0 8px;
  }

  /* Shown on hover and focus */
  .actions {
    display: flex;
    padding-right: 4px;
  }

  .row:not(:hover, :focus-within) .actions {
    display: none;
  }

  .actions .icon-btn {
    width: 26px;
    height: 26px;
  }

  .pinned {
    color: var(--accent);
  }
</style>
