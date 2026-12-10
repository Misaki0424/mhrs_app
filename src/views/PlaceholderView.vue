<script setup lang="ts">
import { useRoute } from 'vue-router'
const route = useRoute()
</script>

<template>
  <main class="placeholder">
    <h1>{{ route.meta.title ?? '準備中' }}</h1>
    <p>この画面はこれから作ります。</p>
    <RouterLink to="/">ホームへ</RouterLink>
  </main>
</template>

<style scoped>
.placeholder { padding: 24px; display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }
h1 { margin: 0; font-size: 19px; }
</style>
