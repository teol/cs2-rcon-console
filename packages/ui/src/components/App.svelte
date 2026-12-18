<script lang="ts">
  import { onMount } from "svelte";
  import { CommandLibrary } from "../lib/command-library.svelte";
  import { CommandLine } from "../lib/command-line.svelte";
  import { resolveLines, type LibraryCommand } from "../lib/commands";
  import { RconSession } from "../lib/rcon-session.svelte";
  import CommandEditor, { type EditedCommand } from "./CommandEditor.svelte";
  import CommandPanel from "./CommandPanel.svelte";
  import ConfirmDialog, { type Confirmation } from "./ConfirmDialog.svelte";
  import Console from "./Console.svelte";
  import InactivityWarning from "./InactivityWarning.svelte";
  import PlayerList from "./PlayerList.svelte";
  import ServerHealth from "./ServerHealth.svelte";
  import ServerPicker from "./ServerPicker.svelte";
  import TopBar from "./TopBar.svelte";

  interface Props {
    onSessionExpired: () => void;
    /** Omitted when logging out makes no sense (desktop app). */
    onLogout?: () => void;
  }

  let { onSessionExpired, onLogout }: Props = $props();

  const session = new RconSession(() => onSessionExpired());
  const library = new CommandLibrary();
  const commandLine = new CommandLine(
    () => session.commandHistory,
    () => library.all,
  );
  const { inactivity } = session;

  let confirmation = $state.raw<Confirmation | null>(null);
  /** The command being added (`null` id) or changed. */
  let editing = $state.raw<EditedCommand | null>(null);
  let consoleInput = $state<HTMLInputElement>();

  onMount(() => {
    session.open();
    return () => session.close();
  });

  function runCommand(command: LibraryCommand, value?: string) {
    const lines = resolveLines(command, value);
    if (!command.confirm) return session.executeAll(lines);
    confirmation = {
      title: `Run "${command.label}"?`,
      commands: lines,
      confirmLabel: "Run",
      onConfirm: () => session.executeAll(lines),
    };
  }

  function changeMap(map: string) {
    const command = `changelevel ${map}`;
    confirmation = {
      title: `Change the map to ${map}?`,
      note: "The current match ends and every player loads the new map.",
      commands: [command],
      confirmLabel: "Change map",
      onConfirm: () => session.execute(command),
    };
  }

  /** Lets the user complete or change a command before running it. */
  function editInConsole(text: string) {
    commandLine.set(text);
    consoleInput?.focus();
  }
</script>

<svelte:window
  onmousemove={inactivity.touch}
  onkeydown={inactivity.touch}
  onclick={inactivity.touch}
/>

<TopBar {session} {onLogout} />

{#if !session.backendConnected}
  <p class="banner" role="status">The RCON backend cannot be reached. Reconnecting...</p>
{/if}

{#if inactivity.secondsLeft !== null}
  <InactivityWarning
    secondsLeft={inactivity.secondsLeft}
    onStayConnected={() => inactivity.start()}
    onDisconnect={() => session.disconnect()}
  />
{/if}

{#if session.connected}
  <div class="workspace">
    <CommandPanel
      {library}
      currentMap={session.status?.map}
      onRun={runCommand}
      onChangeMap={changeMap}
      onEditInConsole={editInConsole}
      onAdd={() => (editing = { id: null })}
      onEdit={(command) => (editing = { id: command.id, command })}
    />
    <Console {session} {commandLine} bind:input={consoleInput} />
    <aside class="side">
      <PlayerList
        players={session.players}
        maxPlayers={session.status?.maxPlayers}
        onCommand={(command) => session.execute(command)}
      />
      <ServerHealth {session} />
    </aside>
  </div>
{:else}
  <ServerPicker {session} />
{/if}

{#if confirmation}
  <ConfirmDialog {...confirmation} onClose={() => (confirmation = null)} />
{/if}

{#if editing}
  <CommandEditor {library} {...editing} onClose={() => (editing = null)} />
{/if}

<style>
  .banner {
    padding: 8px 20px;
    background: var(--danger);
    color: #fff;
    font-weight: 700;
  }

  .workspace {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(250px, 300px) minmax(0, 1fr) minmax(290px, 340px);
  }

  .side {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-left: 1px solid var(--line);
  }

  /* The players go under the console when the window is narrow */
  @media (max-width: 1080px) {
    .workspace {
      grid-template-columns: 250px minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr) minmax(0, 40%);
    }

    .workspace > :global(:first-child) {
      grid-row: span 2;
    }

    .side {
      flex-direction: row;
      border-left: none;
      border-top: 1px solid var(--line);
    }

    .side > :global(*) {
      flex: 1;
      min-width: 0;
    }
  }
</style>
