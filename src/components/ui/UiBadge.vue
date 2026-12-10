<script setup lang="ts">
// 小さなラベル：accent（オレンジの枠）／info（青）／warm（赤）／danger（非表示・削除など）／neutral
withDefaults(
  defineProps<{ variant?: 'accent' | 'info' | 'warm' | 'danger' | 'neutral' }>(),
  { variant: 'neutral' },
)
</script>

<template>
  <span class="ui-badge" :class="variant"><slot /></span>
</template>

<style scoped>
.ui-badge {
  height: 20px; padding: 0 8px; display: inline-flex; align-items: center; flex-shrink: 0;
  border-radius: 4px; font-size: 11px; font-weight: 700; white-space: nowrap;
}
.info { background: var(--info-bg); color: var(--info-fg); }
.warm { background: var(--warm-bg); color: var(--warm-fg); }
.accent { background: transparent; color: var(--accent-ink); box-shadow: inset 0 0 0 1px var(--accent-deep); }
.danger { background: var(--danger-soft); color: var(--danger-text); }
.neutral { background: var(--surface-2); color: var(--text-sub); font-weight: 500; }
</style>
