<script setup lang="ts">
// 採取マップのページ：ランクごとに採れるもの（採取ポイントの数）と、このマップのクエスト
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { PageHeader, SectionTitle, UiButton, UiSegmented } from '@/components/ui'
import FavoriteButton from '@/components/FavoriteButton.vue'
import { loadGathering, loadItems, loadQuests } from '@/data/load'
import { QUEST_CATEGORY_LABEL, RANK_LABEL, type GatheringMap, type Quest, type Rank } from '@/data/types'
import { addRecent } from '@/lib/history'
import { useBack } from '@/lib/back'

const route = useRoute()
const back = useBack()
const map = shallowRef<GatheringMap | null>(null)
const quests = shallowRef<Quest[]>([])
const itemName = shallowRef(new Map<string, string>())
const notFound = ref(false)
const rank = ref<Rank>('master')
const rankOptions: { value: Rank; label: string }[] = [
  { value: 'master', label: 'マスター' },
  { value: 'high', label: '上位' },
  { value: 'low', label: '下位' },
]
const showAllQuests = ref(false)

watch(
  () => route.params.id,
  async (id) => {
    const [maps, items, qs] = await Promise.all([loadGathering(), loadItems(), loadQuests()])
    const m = maps.find((x) => String(x.mapId) === id) ?? null
    map.value = m
    notFound.value = !m
    itemName.value = new Map(items.map((i) => [i.id, i.name]))
    quests.value = m ? qs.filter((q) => q.mapId === m.mapId) : []
    showAllQuests.value = false
    if (m) addRecent({ kind: 'map', id: String(m.mapId), name: m.name })
  },
  { immediate: true },
)

/** そのランクで採れるもの：アイテムごとに、採れる採取ポイントの数と一番高い確率 */
const loot = computed(() => {
  const out = new Map<string, { itemId: string; points: number; prob: number }>()
  for (const p of map.value?.points ?? [])
    for (const e of p.loot[rank.value] ?? []) {
      const cur = out.get(e.itemId) ?? { itemId: e.itemId, points: 0, prob: 0 }
      cur.points += p.count
      cur.prob = Math.max(cur.prob, e.prob)
      out.set(e.itemId, cur)
    }
  return [...out.values()].sort((a, b) => b.points - a.points || b.prob - a.prob)
})
const shownQuests = computed(() => {
  const order = ['master', 'high', 'low', 'village']
  const list = [...quests.value].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || b.star - a.star)
  return showAllQuests.value ? list : list.slice(0, 15)
})
</script>

<template>
  <PageHeader :title="map?.name ?? '採取マップ'" back @back="back">
    <FavoriteButton v-if="map" :item="{ kind: 'map', id: String(map.mapId), name: map.name }" />
  </PageHeader>
  <main class="dp-body">
    <p v-if="notFound" class="dp-sub">このマップは見つかりませんでした。</p>
    <p v-else-if="!map" class="dp-sub" role="status">読み込み中…</p>
    <template v-else>
      <section class="dp-group">
        <SectionTitle><template #title>採れるもの</template></SectionTitle>
        <UiSegmented v-model="rank" :options="rankOptions" label="ランク" />
        <p v-if="!loot.length" class="dp-sub">{{ RANK_LABEL[rank] }}では採取のデータがありません。</p>
        <ul v-else class="dp-list">
          <li v-for="l in loot" :key="l.itemId">
            <RouterLink :to="`/item/${l.itemId}`" class="dp-line">
              <span class="dp-name">{{ itemName.get(l.itemId) ?? l.itemId }}</span>
              <span class="dp-detail">{{ l.points }}か所・最大 {{ l.prob }}%</span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section v-if="quests.length" class="dp-group">
        <SectionTitle>
          <template #title>このマップのクエスト（{{ quests.length }}）</template>
          <UiButton v-if="quests.length > 15" variant="ghost" size="sm" @click="showAllQuests = !showAllQuests">{{ showAllQuests ? 'たたむ' : '全部見る' }}</UiButton>
        </SectionTitle>
        <ul class="dp-list">
          <li v-for="q in shownQuests" :key="q.no">
            <RouterLink :to="`/quest/${q.no}`" class="dp-line">
              <span class="dp-name">{{ q.name }}</span>
              <span class="dp-detail">{{ QUEST_CATEGORY_LABEL[q.category] }}★{{ q.star }}{{ q.ex ? 'EX' : '' }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>
    </template>
  </main>
</template>
