<script lang="ts">
  import { onMount } from "svelte";
  import { login, type SessionInfo } from "../lib/auth";

  interface Props {
    method: SessionInfo["method"];
    onSuccess: () => void;
  }

  let { method, onSuccess }: Props = $props();

  let password = $state("");
  let error = $state<string | null>(null);
  let pending = $state(false);
  let input = $state<HTMLInputElement>();

  onMount(() => input?.focus());

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    pending = true;
    error = await login(password);
    pending = false;
    if (error === null) onSuccess();
  }
</script>

<div class="login-screen">
  <form class="login-card" onsubmit={handleSubmit}>
    <div class="logo">CS2 RCON <span>Console</span></div>
    {#if method === "token"}
      <p>This session has expired. Restart the application.</p>
    {:else}
      <div class="input-group">
        <label for="accessPassword">Access password</label>
        <input
          id="accessPassword"
          type="password"
          autocomplete="current-password"
          bind:value={password}
          bind:this={input}
        />
      </div>
      {#if error}
        <p class="login-error" role="alert">{error}</p>
      {/if}
      <button class="btn btn-connect" type="submit" disabled={pending || !password}>Log in</button>
    {/if}
  </form>
</div>
