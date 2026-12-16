<script lang="ts">
  import { onMount } from "svelte";
  import { RconSession } from "../lib/rcon-session.svelte";
  import Console from "./Console.svelte";
  import InactivityWarning from "./InactivityWarning.svelte";
  import PlayerTable from "./PlayerTable.svelte";
  import ServerStatus from "./ServerStatus.svelte";
  import Sidebar from "./Sidebar.svelte";

  interface Props {
    onSessionExpired: () => void;
    /** Omitted when logging out makes no sense (desktop app). */
    onLogout?: () => void;
  }

  let { onSessionExpired, onLogout }: Props = $props();

  const session = new RconSession(() => onSessionExpired());
  const { inactivity } = session;

  onMount(() => {
    session.open();
    return () => session.close();
  });
</script>

<svelte:window
  onmousemove={inactivity.touch}
  onkeydown={inactivity.touch}
  onclick={inactivity.touch}
/>

<header class="header">
  <div class="header-left">
    <div class="logo">CS2 RCON <span>Console</span></div>
  </div>
  <div class="header-right">
    <div class={["status-badge", { connected: session.connected }]}>
      <div class="status-dot"></div>
      <span>{session.connected ? "Connected" : "Disconnected"}</span>
    </div>
    {#if onLogout}
      <button class="btn btn-toolbar" onclick={onLogout}>Log out</button>
    {/if}
  </div>
</header>

{#if inactivity.secondsLeft !== null}
  <InactivityWarning
    secondsLeft={inactivity.secondsLeft}
    onStayConnected={() => inactivity.start()}
    onDisconnect={() => session.disconnect()}
  />
{/if}

<div class="main">
  <Sidebar {session} />
  <div class="content-area">
    {#if session.connected}
      <ServerStatus {session} />
      <PlayerTable
        players={session.players}
        maxPlayers={session.status?.maxPlayers ?? 0}
        onCommand={(command) => session.execute(command)}
      />
    {/if}
    <Console {session} />
  </div>
</div>
