<script setup lang="ts">
import { computed } from 'vue'
import { PageHeader, SectionTitle, UiCard } from '@/components/ui'
import AppMark from '@/components/AppMark.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const name = computed(() => auth.profile?.name ?? '')
</script>

<template>
  <PageHeader title="ホーム" />
  <main class="body">
    <section class="hello paper">
      <AppMark :size="56" />
      <div class="hello-text">
        <p class="kick">ようこそ</p>
        <p class="display greet phrase">{{ name }} さん、ひと狩りいこう</p>
      </div>
    </section>

    <section class="group">
      <SectionTitle><template #title>これから作るもの</template></SectionTitle>
      <UiCard variant="paper" to="/lab/scan">
        <strong class="display">読み取りのお試し</strong>
        <span class="sub">Switch の画面をカメラで映して、護石・珠・名前を読み取れるか試します。</span>
      </UiCard>
      <UiCard variant="paper">
        <strong class="display">機能はこれから足していきます</strong>
        <span class="sub">画面を足すときは src/router/index.ts と src/components/AppShell.vue のメニューに1行ずつ足します。</span>
      </UiCard>
    </section>
  </main>
</template>

<style scoped>
.body { flex: 1; overflow-y: auto; padding: 24px var(--gutter) 48px; display: flex; flex-direction: column; gap: var(--sp-group); }
.hello { padding: var(--sp-pad); display: flex; align-items: center; gap: 16px; background: var(--hero-bg); }
.hello-text { display: flex; flex-direction: column; gap: var(--sp-line); }
.kick { margin: 0; font-size: 12px; font-weight: 700; color: var(--accent-ink); }
.greet { margin: 0; font-size: 18px; color: var(--hero-text); }
.group { display: flex; flex-direction: column; gap: var(--sp-item); }
.sub { font-size: 12px; color: var(--card-sub); }
</style>
