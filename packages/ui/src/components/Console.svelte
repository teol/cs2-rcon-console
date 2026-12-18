<script lang="ts">
  import { formatTimestamp } from "../lib/console-log.svelte";
  import type { RconSession } from "../lib/rcon-session.svelte";
  import { storage } from "../lib/storage";

  let { session }: { session: RconSession } = $props();

  let output: HTMLDivElement;
  let input: HTMLInputElement;
  let command = $state("");
  /** Position in the command history, -1 when typing a new command. */
  let historyIndex = -1;
  let showTimestamps = $state(storage.showTimestamps);

  const lines = $derived(session.console.lines);

  // Keep the latest line visible
  $effect(() => {
    if (lines.length > 0) output.scrollTop = output.scrollHeight;
  });

  $effect(() => {
    if (session.connected) input.focus();
  });

  function toggleTimestamps() {
    showTimestamps = !showTimestamps;
    storage.showTimestamps = showTimestamps;
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const trimmed = command.trim();
    if (!trimmed) return;
    session.execute(trimmed);
    command = "";
    historyIndex = -1;
  }

  function browseHistory(event: KeyboardEvent) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const lastIndex = session.commandHistory.length - 1;
    // No older command: keep what the user typed
    if (event.key === "ArrowUp" && historyIndex >= lastIndex) return;
    historyIndex = Math.max(-1, historyIndex + (event.key === "ArrowUp" ? 1 : -1));
    command = session.commandHistory[historyIndex] ?? "";
  }
</script>

<div class="console-area">
  <div class="console-toolbar">
    <div class="console-title">▸ Console Output</div>
    <div class="console-toolbar-actions">
      <!-- DISABLED(live-logs)
      <button
        class={["btn btn-toolbar", { active: session.logStreaming }]}
        disabled={!session.connected}
        title={session.logStreaming ? "Disable live log streaming" : "Enable live log streaming"}
        onclick={() => session.toggleLogStreaming()}
      >
        {session.logStreaming ? "◉" : "○"} Live
      </button>
      -->
      <button
        class={["btn btn-toolbar", { active: showTimestamps }]}
        title={showTimestamps ? "Hide timestamps" : "Show timestamps"}
        onclick={toggleTimestamps}
      >
        ⏰ Time
      </button>
      <button class="btn btn-clear" onclick={() => session.console.clear()}>Clear</button>
    </div>
  </div>

  <div class="console-output" bind:this={output}>
    {#each lines as line (line.id)}
      <!-- Responses preserve whitespace: keep the text on one line -->
      <!-- prettier-ignore -->
      <div class={["console-line", line.type]}>{#if showTimestamps}<span class="console-timestamp">{formatTimestamp(line.timestamp)}</span>{/if}{line.text}</div>
    {/each}
  </div>

  <form class="console-input-bar" onsubmit={handleSubmit}>
    <span class="input-prefix">❯</span>
    <input
      type="text"
      id="commandInput"
      aria-label="RCON command"
      autocomplete="off"
      placeholder="Enter RCON command..."
      disabled={!session.connected}
      bind:value={command}
      bind:this={input}
      onkeydown={browseHistory}
    />
    <button class="btn btn-send" type="submit" disabled={!session.connected}>Send</button>
  </form>
</div>
