<script lang="ts">
  interface Props {
    data: number[];
    /** A CSS color, such as `var(--info)`. */
    color: string;
    width?: number;
    height?: number;
  }

  let { data, color, width = 160, height = 28 }: Props = $props();

  const PADDING = 2;

  const line = $derived.by(() => {
    const min = Math.min(...data);
    const range = Math.max(...data) - min || 1;
    return data
      .map((value, i) => {
        const x = PADDING + (i / (data.length - 1)) * (width - PADDING * 2);
        const y = height - PADDING - ((value - min) / range) * (height - PADDING * 2);
        return `${x},${y}`;
      })
      .join(" ");
  });
</script>

<svg
  {width}
  {height}
  viewBox={`0 0 ${width} ${height}`}
  class="sparkline"
  style:color
  aria-hidden="true"
>
  {#if data.length >= 2}
    <polyline
      points={line}
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  {:else}
    <line
      x1={PADDING}
      x2={width - PADDING}
      y1={height / 2}
      y2={height / 2}
      stroke="var(--raised)"
      stroke-dasharray="3 4"
    />
  {/if}
</svg>

<style>
  .sparkline {
    display: block;
    width: 100%;
    min-width: 0;
  }
</style>
