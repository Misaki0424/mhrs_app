<script setup lang="ts">
// 画面右上の「マイページ」への入口（メニューには出さない）
</script>

<template>
  <RouterLink to="/mypage" class="account" aria-label="マイページ">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6" />
    </svg>
  </RouterLink>
</template>

<style scoped>
.account { width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; color: var(--text-sub); }
.account:hover { background: var(--surface-2); color: var(--text); }
</style>
