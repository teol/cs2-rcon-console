<script lang="ts">
  import type { CommandLibrary } from "../lib/command-library.svelte";
  import { CUSTOM_GROUP, maps, type LibraryCommand } from "../lib/commands";
  import CommandRow from "./CommandRow.svelte";
  import Icon from "./Icon.svelte";

  interface Props {
    library: CommandLibrary;
    currentMap: string | undefined;
    onRun: (command: LibraryCommand, value?: string) => void;
    onChangeMap: (map: string) => void;
    onEditInConsole: (text: string) => void;
    onAdd: () => void;
    onEdit: (command: LibraryCommand) => void;
  }

  let { library, currentMap, onRun, onChangeMap, onEditInConsole, onAdd, onEdit }: Props = $props();

  const MAPS_GROUP = "maps";
</script>

{#snippet rows(commands: LibraryCommand[])}
  <ul class="rows">
    {#each commands as command (command.id)}
      <CommandRow
        {command}
        pinned={library.isPinned(command.id)}
        {onRun}
        onTogglePin={() => library.togglePin(command.id)}
        {onEditInConsole}
        {onEdit}
      />
    {/each}
  </ul>
{/snippet}

{#snippet mapGrid(names: string[])}
  <ul class="maps">
    {#each names as map (map)}
      <li>
        <button
          class={["map mono", { current: map === currentMap }]}
          aria-current={map === currentMap}
          title={map === currentMap ? "Current map" : `Change the map to ${map}`}
          onclick={() => onChangeMap(map)}
        >
          {map}
        </button>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet section(id: string, label: string, count: number)}
  {@const open = library.isOpen(id)}
  <button class="section-toggle" aria-expanded={open} onclick={() => library.toggleGroup(id)}>
    <Icon name={open ? "chevron-down" : "chevron-right"} size={14} />
    <span class="section-label">{label}</span>
    <span class="count">{count}</span>
  </button>
{/snippet}

<nav class="panel" aria-label="Commands">
  <div class="head">
    <h2 class="title">Commands</h2>
    <button class="btn" onclick={onAdd}><Icon name="plus" size={14} />New command</button>
  </div>

  <div class="search">
    <Icon name="search" />
    <label class="visually-hidden" for="commandSearch">Search commands and maps</label>
    <input
      id="commandSearch"
      class="field"
      type="search"
      placeholder="Search commands and maps"
      autocomplete="off"
      bind:value={library.query}
    />
  </div>

  <div class="scroll">
    {#if library.matches}
      {@const { commands, maps: matchingMaps } = library.matches}
      {#if commands.length === 0 && matchingMaps.length === 0}
        <p class="empty">
          Nothing matches "{library.query.trim()}".
          <button class="link" onclick={onAdd}>Add a command</button>
        </p>
      {/if}
      {#if commands.length > 0}
        {@render rows(commands)}
      {/if}
      {#if matchingMaps.length > 0}
        <h3 class="section-title">Change map</h3>
        {@render mapGrid(matchingMaps)}
      {/if}
    {:else}
      <h3 class="section-title">Pinned</h3>
      {#if library.pinned.length > 0}
        {@render rows(library.pinned)}
      {:else}
        <p class="empty">Pin the commands you use most to keep them here.</p>
      {/if}

      {@render section(MAPS_GROUP, "Change map", maps.length)}
      {#if library.isOpen(MAPS_GROUP)}
        {@render mapGrid(maps)}
      {/if}

      {#each library.groups as group (group.id)}
        {@render section(group.id, group.label, group.commands.length)}
        {#if library.isOpen(group.id)}
          {#if group.commands.length > 0}
            {@render rows(group.commands)}
          {:else if group.id === CUSTOM_GROUP.id}
            <p class="empty">
              Commands you add show up here.
              <button class="link" onclick={onAdd}>Add a command</button>
            </p>
          {/if}
        {/if}
      {/each}
    {/if}
  </div>
</nav>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-right: 1px solid var(--line);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 12px 0 16px;
  }

  .title {
    font-size: 15px;
  }

  .search {
    position: relative;
    margin: 10px 12px 6px;
    color: var(--text-faint);
  }

  .search :global(svg) {
    position: absolute;
    left: 10px;
    top: 10px;
  }

  .search .field {
    padding-left: 32px;
  }

  .scroll {
    flex: 1;
    overflow-y: auto;
    padding: 0 8px 16px;
  }

  .section-title,
  .section-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    margin-top: 10px;
    padding: 6px 8px;
    font-size: 13px;
    font-weight: 700;
    text-align: left;
  }

  .section-toggle {
    border-radius: var(--radius);
    color: var(--text);
  }

  .section-toggle:hover {
    background: var(--chrome);
  }

  .section-label {
    flex: 1;
  }

  .count {
    font-weight: 400;
    color: var(--text-muted);
  }

  .section-toggle:hover .count {
    color: var(--text-muted-chrome);
  }

  .maps {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
    padding: 2px 4px 4px;
  }

  .map {
    width: 100%;
    height: 32px;
    padding: 0 10px;
    border: 1px solid var(--chrome);
    border-radius: var(--radius);
    font-size: 13px;
    text-align: left;
  }

  .map:hover {
    background: var(--chrome);
    border-color: var(--control-border);
  }

  .map.current {
    border-color: var(--accent);
    color: var(--accent);
  }

  .empty {
    padding: 4px 8px 8px;
    font-size: 13px;
    color: var(--text-muted);
  }

  .link {
    color: var(--accent);
    text-decoration: underline;
    font-size: inherit;
  }
</style>
