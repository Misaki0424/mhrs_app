<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from '@/components/AppShell.vue'

const route = useRoute()
// メニュー付きの枠に入れる画面：ログインが必要な画面と、meta.shell の画面（さがす など）
// ログイン・初回設定・規約・読み取りのお試しは枠なし
const withShell = computed(() => !!route.meta.requiresAuth || !!route.meta.shell)
</script>

<template>
  <AppShell v-if="withShell"><RouterView /></AppShell>
  <RouterView v-else />
</template>
