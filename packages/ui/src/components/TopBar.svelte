<script lang="ts">
  import { onMount } from "svelte";
  import type { RconSession } from "../lib/rcon-session.svelte";

  interface Props {
    session: RconSession;
    onLogout?: () => void;
  }

  let { session, onLogout }: Props = $props();

  let now = $state(Date.now());
  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  const status = $derived(session.status);
  const updated = $derived.by(() => {
    if (session.statusUpdatedAt === null) return "Waiting for the server...";
    const seconds = Math.max(0, Math.round((now - session.statusUpdatedAt) / 1000));
    return seconds < 2 ? "Updated just now" : `Updated ${seconds} s ago`;
  });

  function format(value: number | undefined, digits = 0, unit = "") {
    return value === undefined ? "–" : `${value.toFixed(digits)}${unit}`;
  }
</script>

<header class="top-bar">
  {#if session.connected}
    <div class="identity">
      <span class="dot connected" aria-hidden="true"></span>
      <div class="names">
        <span class="hostname">{status?.hostname || session.address}</span>
        <span class="address mono">{session.address}, connected</span>
      </div>
    </div>

    <dl class="stats">
      <div>
        <dt>Map</dt>
        <dd class="mono">{status?.map ?? "–"}</dd>
      </div>
      <div>
        <dt>Players</dt>
        <dd>
          {status?.players ?? "–"} of {status?.maxPlayers ?? "–"}{#if status?.bots}, {status.bots}
            bots{/if}
        </dd>
      </div>
      <div>
        <dt>Server FPS</dt>
        <dd>{format(status?.fps, 1)}</dd>
      </div>
      <div>
        <dt>CPU</dt>
        <dd>{format(status?.cpu, 0, "%")}</dd>
      </div>
      <div>
        <dt>Anti-cheat</dt>
        <dd>
          {#if status?.secure === undefined}–{:else if status.secure}Secure{:else}Insecure{/if}
        </dd>
      </div>
    </dl>

    <span class="updated">{updated}</span>
    <button class="btn" onclick={() => session.disconnect()}>Disconnect</button>
  {:else}
    <div class="identity">
      <span class={["dot", { connecting: session.connecting }]} aria-hidden="true"></span>
      <span class="state">{session.connecting ? "Connecting..." : "Not connected"}</span>
    </div>
    <span class="spacer"></span>
  {/if}
  {#if onLogout}
    <button class="btn btn-quiet" onclick={onLogout}>Log out</button>
  {/if}
</header>

<style>
  .top-bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 24px;
    min-height: 56px;
    padding: 8px 16px 8px 20px;
    background: var(--chrome);
    border-bottom: 1px solid var(--line);
    flex: none;
  }

  .identity {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    border: 2px solid var(--text-muted-chrome);
    flex: none;
  }

  .dot.connected {
    border-color: var(--success);
    background: var(--success);
  }

  .dot.connecting {
    border-color: var(--accent);
  }

  .names {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .hostname {
    font-size: 15px;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 320px;
  }

  .address,
  .updated,
  .state {
    font-size: 12px;
    color: var(--text-muted-chrome);
  }

  .state {
    font-size: 14px;
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 24px;
    flex: 1;
  }

  dt {
    font-size: 12px;
    color: var(--text-muted-chrome);
  }

  dd {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .spacer {
    flex: 1;
  }
</style>
