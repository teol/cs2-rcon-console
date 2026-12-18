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

<main class="login">
  <h1 class="title">CS2 RCON Console</h1>
  {#if method === "token"}
    <p class="muted">This session has expired. Restart the application.</p>
  {:else}
    <p class="muted">Enter the access password set on the server running this console.</p>
    <form class="form" onsubmit={handleSubmit}>
      <label class="label" for="accessPassword">Access password</label>
      <div class="row">
        <input
          id="accessPassword"
          class="field"
          type="password"
          autocomplete="current-password"
          aria-invalid={error !== null}
          aria-describedby={error ? "loginError" : undefined}
          bind:value={password}
          bind:this={input}
        />
        <button class="btn btn-primary btn-large" type="submit" disabled={pending || !password}>
          Log in
        </button>
      </div>
      {#if error}
        <p id="loginError" class="error-text" role="alert">{error}</p>
      {/if}
    </form>
  {/if}
</main>

<style>
  .login {
    width: 100%;
    max-width: 460px;
    margin: auto;
    padding: 24px;
  }

  .title {
    font-size: 26px;
    line-height: 1.2;
  }

  .muted {
    margin: 6px 0 24px;
  }

  .row {
    display: flex;
    gap: 8px;
  }

  .row .field {
    height: 40px;
  }

  .error-text {
    margin-top: 8px;
  }
</style>
