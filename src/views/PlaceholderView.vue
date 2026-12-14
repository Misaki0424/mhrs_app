<script setup lang="ts">
import { useRoute } from 'vue-router'
import { PageHeader } from '@/components/ui'
import AccountButton from '@/components/AccountButton.vue'
const route = useRoute()
</script>

<template>
  <PageHeader :title="String(route.meta.title ?? '準備中')"><AccountButton /></PageHeader>
  <main class="placeholder">
    <p>この画面はこれから作ります（設計は docs/APP-DESIGN.md）。</p>
    <RouterLink to="/">さがすへ</RouterLink>
  </main>
</template>

<style scoped>
.placeholder { padding: 24px var(--gutter); display: flex; flex-direction: column; gap: var(--sp-item); align-items: flex-start; }
p { margin: 0; }
</style>
