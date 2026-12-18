<script lang="ts" module>
  /** Stroke paths drawn in a 24×24 box. */
  const PATHS = {
    search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4",
    plus: "M12 5v14M5 12h14",
    "chevron-down": "M6 9l6 6 6-6",
    "chevron-right": "M9 6l6 6-6 6",
    close: "M6 6l12 12M18 6 6 18",
    pin: "M9 4h6M10 4v6l-3 4h10l-3-4V4M12 14v6",
    edit: "M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4",
    insert: "M4 6h12M4 12h8M4 18h6M15 13l3 3-3 3M18 16h-6",
    refresh: "M20 12a8 8 0 1 1-2.3-5.7L20 8.6M20 4v4.6h-4.6",
    more: "M5 12h.01M12 12h.01M19 12h.01",
    copy: "M9 9h10v10H9zM5 15V5h10",
    external: "M14 5h5v5M19 5l-8 8M17 14v5H5V7h5",
    check: "M5 12l5 5 9-10",
    alert: "M12 4 2.5 20h19L12 4ZM12 10v4M12 17h.01",
  } as const;

  export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
  interface Props {
    name: IconName;
    size?: number;
  }

  let { name, size = 16 }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={name === "more" ? 3.5 : 2}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d={PATHS[name]} />
</svg>
