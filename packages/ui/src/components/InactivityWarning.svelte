<script lang="ts">
  import Icon from "./Icon.svelte";

  interface Props {
    secondsLeft: number;
    onStayConnected: () => void;
    onDisconnect: () => void;
  }

  let { secondsLeft, onStayConnected, onDisconnect }: Props = $props();
</script>

<div class="warning" role="alert" aria-live="assertive">
  <Icon name="alert" />
  <p class="text">
    Nothing happened for a while: disconnecting in <strong>{secondsLeft} s</strong>.
  </p>
  <button class="btn btn-primary" onclick={onStayConnected}>Stay connected</button>
  <button class="btn btn-quiet" onclick={onDisconnect}>Disconnect now</button>
</div>

<style>
  .warning {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 12px;
    padding: 8px 16px 8px 20px;
    background: var(--well);
    border-bottom: 1px solid var(--accent);
    color: var(--accent);
    flex: none;
  }

  .text {
    flex: 1;
    min-width: 0;
    color: var(--text);
  }

  strong {
    font-variant-numeric: tabular-nums;
  }

  .btn-quiet {
    color: var(--text-faint);
  }
</style>
