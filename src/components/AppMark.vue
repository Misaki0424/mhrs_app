<script setup lang="ts">
// アプリのロゴ（このアプリのオリジナル）：地平線から昇る太陽。飾りなので読み上げない
// ゲーム公式のロゴ・キャラクター・絵は使わない
withDefaults(defineProps<{ size?: number }>(), { size: 56 })
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 64 64" class="mark" aria-hidden="true" focusable="false">
    <circle cx="32" cy="32" r="32" fill="#fde3cf" />
    <g stroke="#c9661c" stroke-width="3.2" stroke-linecap="round">
      <path d="M32 12v6M17.9 17.9l4.2 4.2M46.1 17.9l-4.2 4.2M12 32h6M46 32h6" />
    </g>
    <path d="M20 40a12 12 0 0 1 24 0z" fill="#f0883a" />
    <path d="M12 40h40" stroke="#262b36" stroke-width="3.2" stroke-linecap="round" />
    <path d="M18 47h28" stroke="#262b36" stroke-width="3.2" stroke-linecap="round" opacity="0.45" />
  </svg>
</template>

<style scoped>
.mark { flex-shrink: 0; display: block; }
</style>
