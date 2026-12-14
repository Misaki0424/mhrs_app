<script setup lang="ts">
// 素材のページ：どこで手に入るか／何に使うか
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PageHeader, SectionTitle, UiBadge, UiButton } from '@/components/ui'
import FavoriteButton from '@/components/FavoriteButton.vue'
import { loadArmor, loadDecorations, loadGathering, loadItems, loadMonsters, loadQuests, loadWeapons } from '@/data/load'
import { RANK_LABEL, type Item, type Rank } from '@/data/types'
import {
  anomalySources, gatheringSources, itemUses, monsterSources, questSources,
  type AnomalySource, type GatheringSource, type ItemUse, type MonsterSource, type QuestSource,
} from '@/lib/item-sources'
import { addRecent } from '@/lib/history'

const route = useRoute()
const router = useRouter()

const item = shallowRef<Item | null>(null)
const notFound = ref(false)
const fromMonsters = shallowRef<MonsterSource[]>([])
const fromAnomaly = shallowRef<AnomalySource[]>([])
const fromGathering = shallowRef<GatheringSource[]>([])
const fromQuests = shallowRef<QuestSource[]>([])
const uses = shallowRef<ItemUse[]>([])
/** 防具の部位 → シリーズ（防具のページはシリーズごと） */
const seriesOf = shallowRef(new Map<string, number>())
const useLink = (u: ItemUse) => (u.kind === 'armor' ? `/armor/${seriesOf.value.get(u.id) ?? ''}` : `/${u.kind}/${u.id}`)

watch(
  () => route.params.id,
  async (id) => {
    const [items, monsters, gathering, quests, decorations, armor, weapons] = await Promise.all([
      loadItems(), loadMonsters(), loadGathering(), loadQuests(), loadDecorations(), loadArmor(), loadWeapons(),
    ])
    const it = items.find((i) => i.id === id) ?? null
    item.value = it
    notFound.value = !it
    if (!it) return
    addRecent({ kind: 'item', id: it.id, name: it.name })
    fromMonsters.value = monsterSources(it.id, monsters)
    fromAnomaly.value = anomalySources(it.id, monsters)
    fromGathering.value = gatheringSources(it.id, gathering)
    fromQuests.value = questSources(it.id, quests)
    uses.value = itemUses(it, { decorations, armor, weapons })
    seriesOf.value = new Map(armor.flatMap((sr) => sr.pieces.map((p) => [p.id, sr.id] as const)))
    showAllQuests.value = false
    showAllUses.value = false
  },
  { immediate: true },
)

/** モンスターごとにまとめる（いちばん出やすい行が上のモンスターから） */
const monsterGroups = computed(() => {
  const map = new Map<string, { id: string; name: string; rows: MonsterSource[] }>()
  for (const s of fromMonsters.value) {
    const g = map.get(s.monsterId) ?? { id: s.monsterId, name: s.monsterName, rows: [] }
    g.rows.push(s)
    map.set(s.monsterId, g)
  }
  const order: Rank[] = ['master', 'high', 'low']
  for (const g of map.values()) g.rows.sort((a, b) => order.indexOf(a.rank) - order.indexOf(b.rank) || b.prob - a.prob)
  return [...map.values()]
})

/** 傀異討究：Lv帯ごとに、出るモンスターをまとめる（そのモンスターでいちばん高い確率つき） */
const anomalyBands = computed(() => {
  const bands = new Map<string, { label: string; lvMin: number; special: boolean; monsters: Map<string, { id: string; name: string; prob: number }> }>()
  for (const a of fromAnomaly.value) {
    const key = a.special ? 'special' : `${a.lvMin}-${a.lvMax}`
    const band = bands.get(key) ?? {
      label: a.special ? '特別個体' : `Lv${a.lvMin}〜${a.lvMax}`, lvMin: a.special ? 9999 : a.lvMin, special: a.special, monsters: new Map(),
    }
    const m = band.monsters.get(a.monsterId)
    if (!m || m.prob < a.prob) band.monsters.set(a.monsterId, { id: a.monsterId, name: a.monsterName, prob: a.prob })
    bands.set(key, band)
  }
  return [...bands.values()]
    .sort((a, b) => a.lvMin - b.lvMin)
    .map((b) => ({ ...b, monsters: [...b.monsters.values()].sort((x, y) => y.prob - x.prob) }))
})
/** 採取：マップごとに、採れるランクを並べる */
const gatheringGroups = computed(() => {
  const map = new Map<string, { name: string; mapId: number; ranks: { rank: Rank; points: number }[] }>()
  for (const s of fromGathering.value) {
    const g = map.get(s.mapName) ?? { name: s.mapName, mapId: s.mapId, ranks: [] }
    g.ranks.push({ rank: s.rank, points: s.points })
    map.set(s.mapName, g)
  }
  return [...map.values()]
})

const showAllQuests = ref(false)
const shownQuests = computed(() => (showAllQuests.value ? fromQuests.value : fromQuests.value.slice(0, 10)))

const USE_LABEL: Record<ItemUse['kind'], string> = { deco: '珠', armor: '防具', weapon: '武器' }
const showAllUses = ref(false)
const useGroups = computed(() =>
  (['deco', 'armor', 'weapon'] as ItemUse['kind'][])
    .map((kind) => {
      const list = uses.value.filter((u) => u.kind === kind)
      return { kind, total: list.length, list: showAllUses.value ? list : list.slice(0, 12) }
    })
    .filter((g) => g.total),
)

const nothing = computed(
  () => !fromMonsters.value.length && !fromAnomaly.value.length && !fromGathering.value.length && !fromQuests.value.length,
)

function back() {
  if (window.history.length > 1) router.back()
  else void router.push('/')
}
</script>

<template>
  <PageHeader :title="item?.name ?? '素材'" back @back="back">
    <template #after-title><UiBadge v-if="item" variant="neutral">レア{{ item.rare }}</UiBadge></template>
    <FavoriteButton v-if="item" :item="{ kind: 'item', id: item.id, name: item.name }" />
  </PageHeader>
  <main class="body">
    <p v-if="notFound" class="sub">この素材は見つかりませんでした。</p>
    <p v-else-if="!item" class="sub" role="status">読み込み中…</p>
    <template v-else>
      <p v-if="item.categories.length" class="sub">
        {{ item.categories.join('・') }}として使える（{{ item.categoryPoint }}pt）
      </p>

      <SectionTitle><template #title>どこで手に入るか</template></SectionTitle>
      <p v-if="nothing" class="sub">入手先が見つかりませんでした（交易・調合などで手に入るものかもしれません）。</p>

      <section v-if="anomalyBands.length" class="group">
        <SectionTitle tag="h3"><template #title>傀異討究</template></SectionTitle>
        <p class="sub">Lv帯ごとに、出るモンスター（剥ぎ取り・部位破壊・報酬でいちばん高い確率）。</p>
        <ul class="list">
          <li v-for="b in anomalyBands" :key="b.label" class="block">
            <span class="band"><UiBadge variant="accent">{{ b.label }}</UiBadge><span class="detail">{{ b.monsters.length }}体</span></span>
            <span class="chips">
              <RouterLink v-for="m in b.monsters" :key="m.id" :to="`/monster/${m.id}`" class="chip">{{ m.name }} <b>{{ m.prob }}%</b></RouterLink>
            </span>
          </li>
        </ul>
      </section>

      <section v-if="monsterGroups.length" class="group">
        <SectionTitle tag="h3"><template #title>モンスター</template></SectionTitle>
        <ul class="list">
          <li v-for="g in monsterGroups" :key="g.id">
            <RouterLink :to="`/monster/${g.id}`" class="block link">
              <span class="block-title">{{ g.name }}</span>
              <span v-for="(r, i) in g.rows" :key="i" class="line inner">
                <UiBadge variant="neutral">{{ RANK_LABEL[r.rank] }}</UiBadge>
                <span class="detail grow">{{ r.label }}</span>
                <span class="num">{{ r.prob }}%</span>
              </span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section v-if="gatheringGroups.length" class="group">
        <SectionTitle tag="h3"><template #title>採取</template></SectionTitle>
        <ul class="list">
          <li v-for="g in gatheringGroups" :key="g.name">
            <RouterLink :to="`/map/${g.mapId}`" class="line link">
              <span class="name">{{ g.name }}</span>
              <UiBadge v-for="r in g.ranks" :key="r.rank" variant="info">{{ RANK_LABEL[r.rank] }}・{{ r.points }}か所</UiBadge>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section v-if="fromQuests.length" class="group">
        <SectionTitle tag="h3">
          <template #title>クエスト報酬</template>
          <UiButton v-if="fromQuests.length > 10" variant="ghost" size="sm" @click="showAllQuests = !showAllQuests">
            {{ showAllQuests ? 'たたむ' : `全部（${fromQuests.length}件）` }}
          </UiButton>
        </SectionTitle>
        <ul class="list">
          <li v-for="(q, i) in shownQuests" :key="i">
            <RouterLink :to="`/quest/${q.questNo}`" class="line link">
              <span class="name">{{ q.questName }}</span>
              <span class="detail">{{ q.label }}</span>
              <span class="num">{{ q.prob }}%</span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section class="group spaced">
        <SectionTitle>
          <template #title>何に使うか</template>
          <UiButton v-if="useGroups.some((g) => g.total > 12)" variant="ghost" size="sm" @click="showAllUses = !showAllUses">
            {{ showAllUses ? 'たたむ' : '全部見る' }}
          </UiButton>
        </SectionTitle>
        <p v-if="!useGroups.length" class="sub">装備や珠の素材には使われていません。</p>
        <div v-for="g in useGroups" :key="g.kind" class="group">
          <SectionTitle tag="h3"><template #title>{{ USE_LABEL[g.kind] }}（{{ g.total }}）</template></SectionTitle>
          <ul class="list">
            <li v-for="u in g.list" :key="u.id">
              <RouterLink :to="useLink(u)" class="line link">
                <span class="name">{{ u.name }}</span>
                <span class="detail">{{ u.category ? `${u.category}として ${u.num}pt` : `×${u.num}` }}</span>
              </RouterLink>
            </li>
          </ul>
        </div>
      </section>
    </template>
  </main>
</template>

<style scoped>
.body { flex: 1; overflow-y: auto; padding: 16px var(--gutter) 48px; display: flex; flex-direction: column; gap: var(--sp-item); max-width: 860px; }
.group { display: flex; flex-direction: column; gap: var(--sp-item); }
.spaced { margin-top: var(--sp-group); }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list li + li { border-top: 1px solid var(--border-weak); }
.line { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 6px 14px; color: var(--card-text); text-decoration: none; font-size: 14px; flex-wrap: wrap; }
.line .name { flex: 1; min-width: 8em; }
.detail { font-size: 12px; color: var(--card-sub); }
.grow { flex: 1; }
.num { margin-left: auto; font-weight: 700; font-size: 14px; white-space: nowrap; }
.link:hover { background: var(--card-hi); }
.block { display: flex; flex-direction: column; padding: 10px 14px; gap: 2px; color: var(--card-text); text-decoration: none; }
.block-title { font-size: 15px; font-weight: 700; }
.line.inner { min-height: 32px; padding: 0; }
.band { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  display: inline-flex; align-items: center; gap: 4px; min-height: 32px; padding: 0 10px; border-radius: var(--radius-s);
  background: var(--surface-2); color: var(--card-text); font-size: 13px; text-decoration: none;
}
.chip:hover { background: var(--card-hi); }
.chip b { font-size: 12px; }
</style>
