<script lang="ts">
  import type { RconSession } from "../lib/rcon-session.svelte";
  import { DEFAULT_PORT, formatLastConnection, parseAddress } from "../lib/servers";
  import type { SavedServer } from "../lib/storage";
  import Icon from "./Icon.svelte";

  let { session }: { session: RconSession } = $props();

  const NEW_SERVER = "new";

  /** Server whose password field is open, or `NEW_SERVER` for the address form. */
  // svelte-ignore state_referenced_locally
  let selected = $state<string>(session.servers[0]?.key ?? NEW_SERVER);
  /** Form that was submitted last, to show its error under it. */
  let submitted = $state<string | null>(null);
  let password = $state("");
  let host = $state("");
  let port = $state("");

  const error = $derived(submitted === selected ? session.connectError : null);

  function select(key: string) {
    if (selected === key) return;
    selected = key;
    password = "";
  }

  function connect(event: SubmitEvent, server?: SavedServer) {
    event.preventDefault();
    submitted = selected;
    const address = server ?? parseAddress(host, port);
    session.connect(address.host, address.port, password);
  }

  function focusOnMount(element: HTMLElement) {
    element.focus();
  }
</script>

{#snippet passwordField(id: string, focus: boolean)}
  <label class="label" for={id}>RCON password</label>
  <div class="field-row">
    <input
      {id}
      class="field mono"
      type="password"
      autocomplete="off"
      aria-invalid={error !== null}
      aria-describedby={error ? `${id}Error` : undefined}
      bind:value={password}
      {@attach focus && focusOnMount}
    />
    <button class="btn btn-primary btn-large" type="submit" disabled={session.connecting}>
      {session.connecting ? "Connecting..." : "Connect"}
    </button>
  </div>
  {#if error}
    <p id={`${id}Error`} class="error-text" role="alert">{error}</p>
  {/if}
{/snippet}

<main class="picker">
  <h1 class="title">Choose a server</h1>
  <p class="muted intro">Servers you connected to are kept here. Their passwords never are.</p>

  <ul class="servers">
    {#each session.servers as server (server.key)}
      {@const open = selected === server.key}
      <li class={["server", { open }]}>
        <button class="server-row" aria-expanded={open} onclick={() => select(server.key)}>
          <span class="server-names">
            <span class="server-name">{server.name ?? server.key}</span>
            {#if server.name}<span class="server-address mono">{server.key}</span>{/if}
          </span>
          <span class="server-meta">
            {#if server.map}<span class="mono">{server.map}</span>{/if}
            <span class="muted">{formatLastConnection(server.date)}</span>
          </span>
        </button>
        {#if open}
          <form class="server-form" onsubmit={(event) => connect(event, server)}>
            {@render passwordField(`password-${server.key}`, true)}
            <button
              class="btn btn-quiet forget"
              type="button"
              onclick={() => session.removeServer(server.key)}
            >
              Forget this server
            </button>
          </form>
        {/if}
      </li>
    {/each}

    <li class={["server", "add", { open: selected === NEW_SERVER }]}>
      <button
        class="server-row"
        aria-expanded={selected === NEW_SERVER}
        onclick={() => select(NEW_SERVER)}
      >
        <span class="add-icon"><Icon name="plus" /></span>
        <span class="server-names">
          <span class="server-name">Add a server</span>
          <span class="muted small">Its address, port and RCON password</span>
        </span>
      </button>
      {#if selected === NEW_SERVER}
        <form class="server-form" novalidate onsubmit={connect}>
          <div class="address">
            <div class="host">
              <label class="label" for="serverHost">Address</label>
              <input
                id="serverHost"
                class="field mono"
                placeholder="203.0.113.24"
                autocomplete="off"
                spellcheck="false"
                bind:value={host}
                {@attach focusOnMount}
              />
            </div>
            <div class="port">
              <label class="label" for="serverPort">Port</label>
              <input
                id="serverPort"
                class="field mono"
                inputmode="numeric"
                placeholder={DEFAULT_PORT}
                autocomplete="off"
                bind:value={port}
              />
            </div>
          </div>
          {@render passwordField("serverPassword", false)}
        </form>
      {/if}
    </li>
  </ul>
</main>

<style>
  .picker {
    flex: 1;
    overflow-y: auto;
    width: 100%;
    max-width: 640px;
    margin: 0 auto;
    padding: 64px 20px;
  }

  .title {
    font-size: 26px;
    line-height: 1.2;
  }

  .intro {
    margin: 6px 0 24px;
  }

  .servers {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .server {
    border: 1px solid transparent;
    border-radius: var(--radius);
  }

  .server.open {
    border-color: var(--raised);
    background: var(--well);
  }

  .server.add {
    margin-top: 8px;
  }

  .server-row {
    display: flex;
    align-items: center;
    gap: 16px;
    width: 100%;
    padding: 12px 14px;
    border-radius: var(--radius);
    text-align: left;
  }

  .server:not(.open) .server-row:hover {
    background: var(--chrome);
  }

  .server:not(.open) .server-row:hover .muted {
    color: var(--text-muted-chrome);
  }

  .server-names {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .server-name {
    font-size: 16px;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .server-address,
  .small {
    font-size: 13px;
    color: var(--text-muted);
  }

  .server-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    font-size: 13px;
  }

  .add-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 1px dashed var(--control-border);
    border-radius: var(--radius);
    color: var(--accent);
    flex: none;
  }

  .server-form {
    display: flex;
    flex-direction: column;
    padding: 0 14px 14px;
  }

  .field-row {
    display: flex;
    gap: 8px;
  }

  .field-row .field {
    height: 40px;
  }

  .error-text {
    margin-top: 6px;
  }

  .forget {
    align-self: flex-start;
    margin-top: 8px;
    padding: 0;
    height: auto;
    text-decoration: underline;
  }

  .address {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
  }

  .host {
    flex: 1;
  }

  .port {
    width: 110px;
  }
</style>
