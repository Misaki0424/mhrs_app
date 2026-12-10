<script setup lang="ts">
// アイコン札：小さな四角に、線のアイコンを1つ。中身の「種類」を示す
// tone: a＝オレンジ系、b＝青系（色はテーマの変数で決まる）
withDefaults(defineProps<{ size?: 'sm' | 'md'; tone?: 'a' | 'b' }>(), { size: 'md', tone: 'a' })
</script>

<template>
  <span class="ui-tile" :class="[size, tone]" aria-hidden="true"><slot /></span>
</template>

<style scoped>
.ui-tile { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: calc(var(--card-radius) * 0.6); }
.a { background: var(--tile-a); color: var(--tile-a-fg); }
.b { background: var(--tile-b); color: var(--tile-b-fg); }
.md { width: 36px; height: 36px; }
.sm { width: 28px; height: 28px; }
.ui-tile :deep(svg) { width: 55%; height: 55%; }
</style>
