<script lang="ts">
  interface Props {
    data: number[];
    label: string;
    color: string;
    width?: number;
    height?: number;
  }

  let { data, label, color, width = 140, height = 36 }: Props = $props();

  const PADDING = 2;
  const gradientId = $props.id();

  const points = $derived.by(() => {
    const min = Math.min(...data);
    const range = Math.max(...data) - min || 1;
    return data.map((value, i) => ({
      x: PADDING + (i / (data.length - 1)) * (width - PADDING * 2),
      y: height - PADDING - ((value - min) / range) * (height - PADDING * 2),
    }));
  });
  const line = $derived(points.map(({ x, y }) => `${x},${y}`).join(" "));
</script>

<div class="sparkline-container">
  <span class="sparkline-label">{label}</span>
  {#if data.length < 2}
    <svg {width} {height} class="sparkline-svg">
      <text
        x={width / 2}
        y={height / 2 + 4}
        text-anchor="middle"
        fill="var(--text-muted)"
        font-size="9"
      >
        waiting...
      </text>
    </svg>
  {:else}
    {@const value = data[data.length - 1]}
    {@const last = points[points.length - 1]}
    <svg {width} {height} class="sparkline-svg">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color={color} stop-opacity="0.3" />
          <stop offset="100%" stop-color={color} stop-opacity="0" />
        </linearGradient>
      </defs>
      <path
        d={`M ${PADDING},${height} L ${line} L ${width - PADDING},${height} Z`}
        fill={`url(#${gradientId})`}
      />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.5" fill={color} />
    </svg>
    <span class="sparkline-value" style:color>
      {Number.isInteger(value) ? value : value.toFixed(1)}
    </span>
  {/if}
</div>
