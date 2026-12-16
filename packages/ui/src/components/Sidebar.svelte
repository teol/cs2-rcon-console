<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
  import { quickCommands } from "../lib/commands";
  import type { RconSession } from "../lib/rcon-session.svelte";
  import type { SavedServer } from "../lib/storage";

  let { session }: { session: RconSession } = $props();

  const DEFAULT_PORT = "27015";

  let host = $state("");
  let port = $state(DEFAULT_PORT);
  let password = $state("");
  let passwordInput: HTMLInputElement;
  const openCategories = new SvelteSet(["Match Control"]);

  function toggleConnection(event: SubmitEvent) {
    event.preventDefault();
    if (session.connected) session.disconnect();
    else session.connect(host.trim(), port.trim() || DEFAULT_PORT, password);
  }

  function toggleCategory(label: string) {
    if (!openCategories.delete(label)) openCategories.add(label);
  }

  function loadServer(server: SavedServer) {
    host = server.host;
    port = server.port;
    passwordInput.focus();
  }
</script>

<aside class="sidebar">
  <div class="sidebar-section">
    <div class="sidebar-title">Connection</div>
    <!-- novalidate: an invalid port must not prevent disconnecting, and the server checks it -->
    <form class="connect-form" novalidate onsubmit={toggleConnection}>
      <div class="input-row">
        <div class="input-group">
          <label for="serverHost">Host / IP</label>
          <input id="serverHost" type="text" placeholder="127.0.0.1" bind:value={host} />
        </div>
        <div class="input-group">
          <label for="serverPort">Port</label>
          <!-- No bind:value: it would turn the port into a number -->
          <input
            id="serverPort"
            type="number"
            placeholder={DEFAULT_PORT}
            value={port}
            oninput={(event) => (port = event.currentTarget.value)}
          />
        </div>
      </div>
      <div class="input-group">
        <label for="rconPassword">RCON Password</label>
        <input
          id="rconPassword"
          type="password"
          placeholder="••••••••"
          autocomplete="off"
          bind:value={password}
          bind:this={passwordInput}
        />
      </div>
      <button class={["btn btn-connect", { disconnect: session.connected }]} type="submit">
        {session.connected ? "Disconnect" : "Connect"}
      </button>
    </form>
  </div>

  <div class="sidebar-section">
    <div class="sidebar-title">Server History</div>
    <div class="history-list">
      {#each session.servers as server (server.key)}
        <div class="history-item">
          <button class="history-load" onclick={() => loadServer(server)}>{server.key}</button>
          <button
            class="history-remove"
            aria-label={`Remove ${server.key}`}
            onclick={() => session.removeServer(server.key)}
          >
            &times;
          </button>
        </div>
      {:else}
        <div class="history-empty">No servers yet</div>
      {/each}
    </div>
  </div>

  <div class="sidebar-section">
    <div class="sidebar-title">Quick Commands</div>
    {#each quickCommands as category (category.label)}
      {@const open = openCategories.has(category.label)}
      <button
        class={["cmd-category", { open }]}
        aria-expanded={open}
        onclick={() => toggleCategory(category.label)}
      >
        {category.label}
      </button>
      {#if open}
        <ul class="cmd-list">
          {#each category.commands as { label, command } (command)}
            <li>
              <button class="cmd-item" onclick={() => session.execute(command)}>{label}</button>
            </li>
          {/each}
        </ul>
      {/if}
    {/each}
  </div>
</aside>
