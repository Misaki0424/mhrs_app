<script setup lang="ts">
// クエストのページ：マップ・★・目的・出るモンスター・報酬
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { PageHeader, SectionTitle, UiBadge } from '@/components/ui'
import FavoriteButton from '@/components/FavoriteButton.vue'
import { loadGathering, loadItems, loadMonsters, loadQuests } from '@/data/load'
import { QUEST_CATEGORY_LABEL, type Quest } from '@/data/types'
import { addRecent } from '@/lib/history'
import { useBack } from '@/lib/back'

const route = useRoute()
const back = useBack()
const quest = shallowRef<Quest | null>(null)
const monsterName = shallowRef(new Map<string, string>())
const itemName = shallowRef(new Map<string, string>())
const hasMap = ref(false)
const notFound = ref(false)

const TYPE_LABEL: Record<string, string> = {
  TOUR: '探索ツアー', COLLECTS: '納品', KILL: '討伐', HUNTING: '狩猟', HYAKURYU: '百竜夜行',
  BOSSRUSH: '連続狩猟', CAPTURE: '捕獲', SPECIAL: '特殊', TRAINING: '修練', ARENA: '闘技',
}

watch(
  () => route.params.id,
  async (id) => {
    const [qs, ms, items, maps] = await Promise.all([loadQuests(), loadMonsters(), loadItems(), loadGathering()])
    const q = qs.find((x) => String(x.no) === id) ?? null
    quest.value = q
    notFound.value = !q
    monsterName.value = new Map(ms.map((m) => [m.id, m.name]))
    itemName.value = new Map(items.map((i) => [i.id, i.name]))
    hasMap.value = !!q && maps.some((m) => m.mapId === q.mapId)
    if (q) addRecent({ kind: 'quest', id: String(q.no), name: q.name })
  },
  { immediate: true },
)
const others = computed(() => (quest.value ? quest.value.monsterIds.filter((id) => !quest.value!.targetIds.includes(id)) : []))
</script>

<template>
  <PageHeader :title="quest?.name ?? 'クエスト'" back @back="back">
    <template #after-title><UiBadge v-if="quest" variant="neutral">★{{ quest.star }}{{ quest.ex ? 'EX' : '' }}</UiBadge></template>
    <FavoriteButton v-if="quest" :item="{ kind: 'quest', id: String(quest.no), name: quest.name }" />
  </PageHeader>
  <main class="dp-body">
    <p v-if="notFound" class="dp-sub">このクエストは見つかりませんでした。</p>
    <p v-else-if="!quest" class="dp-sub" role="status">読み込み中…</p>
    <template v-else>
      <div class="dp-card">
        <dl class="dp-stats">
          <div><dt>種類</dt><dd>{{ QUEST_CATEGORY_LABEL[quest.category] }}</dd></div>
          <div><dt>マップ</dt><dd><RouterLink v-if="hasMap" :to="`/map/${quest.mapId}`">{{ quest.mapName }}</RouterLink><template v-else>{{ quest.mapName ?? '—' }}</template></dd></div>
          <div v-if="quest.types.length"><dt>内容</dt><dd>{{ quest.types.map((t) => TYPE_LABEL[t] ?? t).join('・') }}</dd></div>
        </dl>
        <p v-if="quest.goal" class="dp-text">目的：{{ quest.goal }}</p>
      </div>

      <section v-if="quest.targetIds.length || others.length" class="dp-group">
        <SectionTitle><template #title>モンスター</template></SectionTitle>
        <div class="dp-chips">
          <RouterLink v-for="id in quest.targetIds" :key="id" :to="`/monster/${id}`" class="dp-chip"><b>{{ monsterName.get(id) ?? id }}</b>（目的）</RouterLink>
          <RouterLink v-for="id in others" :key="id" :to="`/monster/${id}`" class="dp-chip">{{ monsterName.get(id) ?? id }}</RouterLink>
        </div>
      </section>

      <section v-for="t in quest.rewards" :key="t.label" class="dp-group">
        <SectionTitle><template #title>{{ t.label }}</template></SectionTitle>
        <ul class="dp-list">
          <li v-for="(e, i) in [...t.entries].sort((a, b) => b.prob - a.prob)" :key="i">
            <RouterLink :to="`/item/${e.itemId}`" class="dp-line">
              <span class="dp-name">{{ itemName.get(e.itemId) ?? e.itemId }}<span v-if="e.num > 1" class="dp-detail"> ×{{ e.num }}</span></span>
              <span class="dp-num">{{ e.prob }}%</span>
            </RouterLink>
          </li>
        </ul>
      </section>
      <p v-if="!quest.rewards.length" class="dp-sub">クエストの報酬のデータはありません（モンスターの報酬は、モンスターのページの素材タブ）。</p>
    </template>
  </main>
</template>
