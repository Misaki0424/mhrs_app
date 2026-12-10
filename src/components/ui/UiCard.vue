<script setup lang="ts">
// カード：paper（カード＝アプリの中の「物」）／surface（暗い面＝読むための場所・入力欄まわり）
// to を渡すとリンクになる。押せるカードはホバーでふちが明るくなる
withDefaults(
  defineProps<{ variant?: 'paper' | 'surface'; to?: string; pad?: 'sm' | 'md' }>(),
  { variant: 'surface', to: undefined, pad: 'md' },
)
</script>

<template>
  <RouterLink v-if="to" :to="to" class="ui-card link" :class="[variant === 'paper' ? 'paper' : 'surface', pad]"><slot /></RouterLink>
  <div v-else class="ui-card" :class="[variant === 'paper' ? 'paper' : 'surface', pad]"><slot /></div>
</template>

<style scoped>
.ui-card { display: flex; flex-direction: column; gap: 8px; min-width: 0; color: inherit; text-decoration: none; }
.sm { padding: 10px 12px; }
.md { padding: 14px 16px; }
.surface { background: var(--surface); border: 1px solid var(--border-weak); border-radius: var(--radius-m); transition: border-color 0.12s; }
.surface.link:hover, .surface.link:focus-visible { border-color: var(--line-hover); outline: none; }
.paper { color: var(--ink); }

</style>
