<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from '@/components/AppShell.vue'

const route = useRoute()
// ログイン後の画面だけメニュー付きの枠に入れる（ログイン・初回設定・規約は枠なし）
const withShell = computed(() => !!route.meta.requiresAuth)
</script>

<template>
  <AppShell v-if="withShell"><RouterView /></AppShell>
  <RouterView v-else />
</template>
