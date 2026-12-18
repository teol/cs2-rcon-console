<!-- Shows the app only once the server has confirmed the login. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { fetchSession, logout, type SessionInfo } from "../lib/auth";
  import App from "./App.svelte";
  import Login from "./Login.svelte";

  const RETRY_DELAY_MS = 2000;

  let session = $state<SessionInfo | null>(null);

  onMount(() => {
    let disposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      try {
        const info = await fetchSession();
        if (!disposed) session = info;
      } catch {
        if (!disposed) retryTimer = setTimeout(load, RETRY_DELAY_MS);
      }
    }

    load();
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
    };
  });

  function setAuthenticated(authenticated: boolean) {
    if (session) session.authenticated = authenticated;
  }

  async function handleLogout() {
    try {
      await logout();
      setAuthenticated(false);
    } catch (err) {
      // The cookie is still valid: stay on the page rather than pretend otherwise
      console.error("Logout failed:", err);
    }
  }
</script>

{#if !session}
  <p class="waiting" role="status">Reaching the RCON backend...</p>
{:else if !session.authenticated}
  <Login method={session.method} onSuccess={() => setAuthenticated(true)} />
{:else}
  <App
    onSessionExpired={() => setAuthenticated(false)}
    onLogout={session.method === "password" ? handleLogout : undefined}
  />
{/if}

<style>
  .waiting {
    margin: auto;
    color: var(--text-muted);
  }
</style>
