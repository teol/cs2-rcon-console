<script lang="ts">
  import type { CommandLine } from "../lib/command-line.svelte";
  import { formatTimestamp } from "../lib/console-log.svelte";
  import type { RconSession } from "../lib/rcon-session.svelte";
  import { storage } from "../lib/storage";

  interface Props {
    session: RconSession;
    commandLine: CommandLine;
    input?: HTMLInputElement;
  }

  let { session, commandLine, input = $bindable() }: Props = $props();

  let output: HTMLDivElement;
  let showTimestamps = $state(storage.showTimestamps);
  let copied = $state(false);

  const lines = $derived(session.console.lines);
  const listId = "commandSuggestions";

  // Keep the latest line visible
  $effect(() => {
    if (lines.length > 0) output.scrollTop = output.scrollHeight;
  });

  $effect(() => {
    if (session.connected) input?.focus();
  });

  function toggleTimestamps() {
    showTimestamps = !showTimestamps;
    storage.showTimestamps = showTimestamps;
  }

  async function copyAll() {
    const text = lines
      .map(
        (line) =>
          `${formatTimestamp(line.timestamp)}  ${line.type === "cmd" ? "> " : ""}${line.text}`,
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      setTimeout(() => (copied = false), 1500);
    } catch {
      session.console.add("The console could not be copied.", "error");
    }
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const command = commandLine.submit();
    if (command) session.execute(command);
  }

  function handleKeydown(event: KeyboardEvent) {
    if (commandLine.keydown(event.key)) event.preventDefault();
  }
</script>

<section class="console" aria-labelledby="consoleTitle">
  <div class="toolbar">
    <h2 class="title" id="consoleTitle">Console</h2>
    <button
      class={["btn btn-quiet", { on: showTimestamps }]}
      aria-pressed={showTimestamps}
      onclick={toggleTimestamps}
    >
      Timestamps
    </button>
    <button class="btn btn-quiet" onclick={copyAll}>{copied ? "Copied" : "Copy"}</button>
    <button class="btn btn-quiet" onclick={() => session.console.clear()}>Clear</button>
  </div>

  <div class="output mono" role="log" bind:this={output}>
    {#each lines as line (line.id)}
      <!-- Responses preserve whitespace: keep the text on one line -->
      <!-- prettier-ignore -->
      <div class={["line", line.type]}>{#if showTimestamps}<span class="time">{formatTimestamp(line.timestamp)}</span>{/if}<span class="text">{line.text}</span></div>
    {/each}
  </div>

  <form class="command-line" onsubmit={handleSubmit}>
    {#if commandLine.items.length > 0}
      <div class="suggestions" id={listId} role="listbox" aria-label="Suggestions">
        {#each commandLine.groups as group (group.label)}
          <div class="group" role="group" aria-label={group.label}>
            <div class="group-label" aria-hidden="true">{group.label}</div>
            {#each group.items as item (item.text)}
              {@const index = commandLine.items.indexOf(item)}
              <!-- Options are picked with the arrow keys from the input, or with the mouse -->
              <!-- svelte-ignore a11y_click_events_have_key_events -->
              <div
                class={["option", { highlighted: index === commandLine.highlighted }]}
                id={`suggestion-${index}`}
                role="option"
                tabindex="-1"
                aria-selected={index === commandLine.highlighted}
                onmousedown={(event) => event.preventDefault()}
                onclick={() => {
                  commandLine.pick(item);
                  input?.focus();
                }}
              >
                <span class="option-text mono">{item.text}</span>
                {#if item.detail}<span class="option-detail">{item.detail}</span>{/if}
              </div>
            {/each}
          </div>
        {/each}
        <p class="keys">Tab completes, arrows move, Escape closes</p>
      </div>
    {/if}

    <label class="visually-hidden" for="commandInput">RCON command</label>
    <input
      id="commandInput"
      class="input mono"
      type="text"
      autocomplete="off"
      spellcheck="false"
      placeholder="Type a command, suggestions appear as you type"
      role="combobox"
      aria-expanded={commandLine.items.length > 0}
      aria-controls={listId}
      aria-autocomplete="list"
      aria-activedescendant={commandLine.highlighted >= 0
        ? `suggestion-${commandLine.highlighted}`
        : undefined}
      disabled={!session.connected}
      value={commandLine.value}
      oninput={(event) => commandLine.input(event.currentTarget.value)}
      onkeydown={handleKeydown}
      onblur={() => commandLine.dismiss()}
      bind:this={input}
    />
    <button class="btn btn-primary btn-large" type="submit" disabled={!session.connected}>
      Run
    </button>
  </form>
</section>

<style>
  .console {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    min-height: 0;
    padding: 8px 12px 12px;
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 2px;
    padding-left: 4px;
  }

  .title {
    flex: 1;
    font-size: 15px;
  }

  .toolbar .btn {
    height: 28px;
    padding: 0 10px;
  }

  .toolbar .on {
    background: var(--chrome);
    color: var(--text-muted-chrome);
  }

  .output {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 12px 14px;
    border-radius: var(--radius);
    background: var(--well);
    font-size: 13px;
    line-height: 1.65;
    color: var(--text);
  }

  .line {
    display: flex;
    gap: 12px;
  }

  .text {
    flex: 1;
    min-width: 0;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .time {
    flex: none;
    color: var(--text-faint);
    user-select: none;
  }

  .cmd .text {
    font-weight: 700;
  }

  .cmd .text::before {
    content: "> ";
    color: var(--accent);
  }

  .response .text {
    color: var(--text-muted);
  }

  .error .text {
    color: var(--danger-text);
  }

  .info .text {
    color: var(--info);
  }

  .system .text {
    color: var(--text-faint);
  }

  .log .text {
    color: var(--info);
  }

  .command-line {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 6px 6px 14px;
    border: 1px solid var(--control-border);
    border-radius: var(--radius);
    background: var(--well);
  }

  .command-line:focus-within {
    border-color: var(--accent);
  }

  .input {
    flex: 1;
    min-width: 0;
    height: 32px;
    border: none;
    background: transparent;
    font-size: 14px;
    outline: none;
  }

  .input::placeholder {
    color: var(--text-faint);
  }

  .suggestions {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(100% + 6px);
    z-index: 10;
    max-height: 360px;
    overflow-y: auto;
    padding: 4px;
    border: 1px solid var(--raised);
    border-radius: var(--radius);
    background: var(--panel);
    box-shadow: var(--shadow);
  }

  .group-label {
    padding: 6px 10px 2px;
    font-size: 12px;
    color: var(--text-muted);
  }

  .option {
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding: 6px 10px;
    border-radius: var(--radius);
    cursor: pointer;
  }

  .option:hover,
  .option.highlighted {
    background: var(--chrome);
  }

  .option-text {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .option-detail {
    font-size: 13px;
    color: var(--text-muted);
    text-align: right;
  }

  .option:hover .option-detail,
  .option.highlighted .option-detail {
    color: var(--text-muted-chrome);
  }

  .keys {
    padding: 6px 10px 4px;
    border-top: 1px solid var(--line-soft);
    margin-top: 4px;
    font-size: 12px;
    color: var(--text-muted);
  }
</style>
