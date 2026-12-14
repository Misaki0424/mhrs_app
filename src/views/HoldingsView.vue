<script setup lang="ts">
// 手持ち：護石・珠・防具・武器・欲しいもの
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PageHeader, UiButton, UiTabs } from '@/components/ui'
import AccountButton from '@/components/AccountButton.vue'
import CharmsPanel from '@/components/holdings/CharmsPanel.vue'
import DecosPanel from '@/components/holdings/DecosPanel.vue'
import ArmorPanel from '@/components/gear/ArmorPanel.vue'
import WeaponsPanel from '@/components/gear/WeaponsPanel.vue'
import WishPanel from '@/components/gear/WishPanel.vue'
import { useHoldingsStore } from '@/stores/holdings'

const store = useHoldingsStore()
const route = useRoute()
const router = useRouter()

type Tab = 'charms' | 'decos' | 'armor' | 'weapons' | 'wish'
const TABS: Tab[] = ['charms', 'decos', 'armor', 'weapons', 'wish']
const tab = ref<Tab>(TABS.find((t) => t === route.query.tab) ?? 'charms')
const setTab = (t: Tab) => {
  tab.value = t
  void router.replace({ query: { tab: t } })
}
const tabOptions = computed(() => [
  { value: 'charms' as Tab, label: '護石', count: store.charms.length },
  { value: 'decos' as Tab, label: '珠', count: [...store.decos.values()].filter((n) => n > 0).length },
  { value: 'armor' as Tab, label: '防具', count: store.armor.size },
  { value: 'weapons' as Tab, label: '武器', count: store.weaponMarks.size },
  { value: 'wish' as Tab, label: '欲しい', count: store.wishes.length },
])

onMounted(() => void store.load())
</script>

<template>
  <PageHeader title="手持ち"><AccountButton /></PageHeader>
  <main class="body">
    <UiTabs :model-value="tab" :options="tabOptions" label="手持ちの種類" @update:model-value="setTab" />
    <div v-if="store.loadError" class="error-box" role="alert">
      <p>{{ store.loadError }}</p>
      <UiButton size="sm" @click="store.load">もう一度読み込む</UiButton>
    </div>
    <p v-else-if="!store.loaded" class="sub" role="status">読み込み中…</p>
    <template v-else>
      <CharmsPanel v-if="tab === 'charms'" />
      <DecosPanel v-else-if="tab === 'decos'" />
      <ArmorPanel v-else-if="tab === 'armor'" />
      <WeaponsPanel v-else-if="tab === 'weapons'" />
      <WishPanel v-else />
    </template>
  </main>
</template>

<style scoped>
.body { flex: 1; overflow-y: auto; padding: 16px var(--gutter) 48px; display: flex; flex-direction: column; gap: var(--sp-item); max-width: 860px; }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.error-box { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; color: var(--danger-text); font-size: 13px; }
.error-box p { margin: 0; }
</style>
