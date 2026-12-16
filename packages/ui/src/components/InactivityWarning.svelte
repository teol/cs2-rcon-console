<script lang="ts">
  interface Props {
    secondsLeft: number;
    onStayConnected: () => void;
    onDisconnect: () => void;
  }

  let { secondsLeft, onStayConnected, onDisconnect }: Props = $props();
</script>

<div class="inactivity-warning" role="alert" aria-live="assertive">
  <div class="inactivity-warning-content">
    <span class="inactivity-warning-icon">⚠</span>
    <span class="inactivity-warning-text">
      Session will disconnect in <strong>{secondsLeft}s</strong> due to inactivity.
    </span>
    <div class="inactivity-warning-actions">
      <button class="btn btn-stay-connected" onclick={onStayConnected}>Stay Connected</button>
      <button class="btn btn-disconnect-now" onclick={onDisconnect}>Disconnect Now</button>
    </div>
  </div>
</div>
