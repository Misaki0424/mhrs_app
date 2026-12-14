<script setup lang="ts">
// モンスターのページ：対策（何が効くか・何をしてくるか）／素材／クエスト
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PageHeader, SectionTitle, UiBadge, UiSegmented, UiTabs } from '@/components/ui'
import FavoriteButton from '@/components/FavoriteButton.vue'
import MonsterNote from '@/components/MonsterNote.vue'
import MonsterLoadouts from '@/components/MonsterLoadouts.vue'
import MonsterWeapons from '@/components/MonsterWeapons.vue'
import { loadItems, loadMonsters, loadQuests, loadSkills } from '@/data/load'
import {
  CONDITION_LABEL, INFLICT_LABEL, INFLICT_SKILLS, QUEST_CATEGORY_LABEL, RANK_LABEL,
  type AttackElement, type Monster, type Quest, type QuestCategory, type Rank,
} from '@/data/types'
import {
  ailmentRanking, breakables, EASE_LABEL, ELEMENT_NAME, elementRanking, PHYSICAL_NAME, weakParts, type PhysicalKind,
} from '@/lib/monster'
import { addRecent } from '@/lib/history'

const route = useRoute()
const router = useRouter()

const monster = shallowRef<Monster | null>(null)
const allLarge = shallowRef<Monster[]>([])
const quests = shallowRef<Quest[]>([])
const itemName = shallowRef(new Map<string, string>())
const skillName = shallowRef(new Map<string, string>())
const notFound = ref(false)

watch(
  () => route.params.id,
  async (id) => {
    const [monsters, qs, items, skills] = await Promise.all([loadMonsters(), loadQuests(), loadItems(), loadSkills()])
    const m = monsters.find((x) => x.id === id) ?? null
    monster.value = m
    notFound.value = !m
    allLarge.value = monsters.filter((x) => x.large)
    quests.value = qs
    itemName.value = new Map(items.map((i) => [i.id, i.name]))
    skillName.value = new Map(skills.map((s) => [s.id, s.name]))
    if (m) {
      addRecent({ kind: 'monster', id: m.id, name: m.name })
      tab.value = m.large ? 'counter' : 'materials'
      rank.value = (['master', 'high', 'low'] as Rank[]).find((r) => m.rewards[r]?.length) ?? 'master'
    }
  },
  { immediate: true },
)

type Tab = 'counter' | 'materials' | 'quests' | 'memo'
const tab = ref<Tab>('counter')
const tabOptions = computed(() =>
  [
    ...(monster.value?.large ? [{ value: 'counter' as Tab, label: '対策' }] : []),
    { value: 'materials' as Tab, label: '素材' },
    { value: 'quests' as Tab, label: 'クエスト', count: monsterQuests.value.length },
    { value: 'memo' as Tab, label: 'メモ' },
  ],
)

// ── 対策 ──
const elements = computed(() => (monster.value ? elementRanking(monster.value) : []))
const physical = computed(() =>
  monster.value ? (['slash', 'impact', 'shot'] as PhysicalKind[]).map((k) => ({ kind: k, parts: weakParts(monster.value!, k) })) : [],
)
const ailments = computed(() => (monster.value ? ailmentRanking(monster.value, allLarge.value) : []))
const breaks = computed(() => (monster.value ? breakables(monster.value) : { parts: [], severable: false }))
const ELEMENT_RESIST: Record<AttackElement, string> = { fire: 's66', water: 's67', thunder: 's69', ice: 's68', dragon: 's70' }
/** やられにはならないが、属性のある攻撃（やられの行と重ならないものだけ） */
const elementOnly = computed(() =>
  (monster.value?.attackElements ?? []).filter((e) => !monster.value!.inflicts.some((i) => (i.kind as string) === e.element)),
)

// ── 素材 ──
const rank = ref<Rank>('master')
const rankOptions = computed(() =>
  (['low', 'high', 'master'] as Rank[]).filter((r) => monster.value?.rewards[r]?.length).map((r) => ({ value: r, label: RANK_LABEL[r] })),
)
const rewardTables = computed(() => monster.value?.rewards[rank.value] ?? [])
const anomalyBands = computed(() => (monster.value?.anomaly ?? []).filter((a) => a.lvMax > 0 || a.special))

// ── クエスト ──
const monsterQuests = computed(() => (monster.value ? quests.value.filter((q) => q.monsterIds.includes(monster.value!.id)) : []))
const questGroups = computed(() =>
  (['village', 'low', 'high', 'master'] as QuestCategory[])
    .map((c) => ({ c, list: monsterQuests.value.filter((q) => q.category === c).sort((a, b) => a.star - b.star) }))
    .filter((g) => g.list.length),
)

function back() {
  if (window.history.length > 1) router.back()
  else void router.push('/')
}
</script>

<template>
  <PageHeader :title="monster?.name ?? 'モンスター'" back @back="back">
    <template #after-title><UiBadge v-if="monster?.species" variant="neutral">{{ monster.species }}</UiBadge></template>
    <FavoriteButton v-if="monster" :item="{ kind: 'monster', id: monster.id, name: monster.name }" />
  </PageHeader>
  <main class="body">
    <p v-if="notFound" class="sub">このモンスターは見つかりませんでした。</p>
    <p v-else-if="!monster" class="sub" role="status">読み込み中…</p>
    <template v-else>
      <p v-if="monster.alias" class="alias">{{ monster.alias }}</p>
      <UiTabs v-model="tab" :options="tabOptions" label="表示するもの" />

      <!-- 対策 -->
      <template v-if="tab === 'counter'">
        <section class="group">
          <SectionTitle><template #title>効く属性</template></SectionTitle>
          <ul class="elements">
            <li v-for="e in elements" :key="e.element" :class="{ strong: e.stars >= 2 }">
              <span class="el-name">{{ ELEMENT_NAME[e.element] }}</span>
              <span class="dots" :aria-label="`効きやすさ ${e.stars}（3段階）`"><i v-for="n in 3" :key="n" :class="{ on: n <= e.stars }" /></span>
              <span class="num">{{ e.value }}<span class="part">{{ e.part }}</span></span>
            </li>
          </ul>
        </section>

        <section class="group">
          <SectionTitle><template #title>狙う部位</template></SectionTitle>
          <div class="cards">
            <div v-for="p in physical" :key="p.kind" class="card">
              <p class="card-title">{{ PHYSICAL_NAME[p.kind] }}</p>
              <p v-for="z in p.parts" :key="z.part" class="line">
                <span>{{ z.part }}</span>
                <span class="num">{{ z.value }}<span v-if="z.changed.length" class="part">変化時 {{ z.changed.join('・') }}</span></span>
              </p>
            </div>
          </div>
        </section>

        <section class="group">
          <SectionTitle><template #title>効く状態異常</template></SectionTitle>
          <ul class="list">
            <li v-for="a in ailments" :key="a.key" class="line">
              <span class="name">{{ CONDITION_LABEL[a.key] }}</span>
              <UiBadge :variant="a.ease === 'easy' ? 'accent' : a.ease === 'hard' ? 'neutral' : 'info'">{{ EASE_LABEL[a.ease] }}</UiBadge>
              <span class="detail">はじめ {{ a.base }}・1回ごとに +{{ a.add }}・上限 {{ a.max }}</span>
            </li>
          </ul>
          <p class="note">効きやすさは、ほかの大型モンスターと比べた順位。数字は状態異常になるまでに必要な量（小さいほど早くなる）。</p>
        </section>

        <section class="group">
          <SectionTitle><template #title>してくる状態異常</template></SectionTitle>
          <p v-if="!monster.inflicts.length && !monster.attackElements.length" class="sub">状態異常や属性の攻撃はありません。</p>
          <ul v-else class="list">
            <li v-for="i in monster.inflicts" :key="i.kind" class="line">
              <span class="name">{{ INFLICT_LABEL[i.kind] }}</span>
              <span class="detail">
                <template v-if="INFLICT_SKILLS[i.kind].length">あると楽：<template v-for="(s, k) in INFLICT_SKILLS[i.kind]" :key="s"><template v-if="k">・</template><RouterLink :to="`/skill/${s}`">{{ skillName.get(s) }}</RouterLink></template></template>
                <template v-else>耐性スキルなし</template>
              </span>
            </li>
            <li v-for="e in elementOnly" :key="e.element" class="line">
              <span class="name">{{ ELEMENT_NAME[e.element] }}属性の攻撃</span>
              <span class="detail">あると楽：<RouterLink :to="`/skill/${ELEMENT_RESIST[e.element]}`">{{ skillName.get(ELEMENT_RESIST[e.element]) }}</RouterLink></span>
            </li>
          </ul>
        </section>

        <section v-if="breaks.parts.length || breaks.severable" class="group">
          <SectionTitle><template #title>壊せる部位</template></SectionTitle>
          <div class="badges">
            <UiBadge v-for="p in breaks.parts" :key="p" variant="neutral">{{ p }}</UiBadge>
            <UiBadge v-if="breaks.severable" variant="warm">尻尾などを切れる</UiBadge>
          </div>
        </section>

        <MonsterWeapons :monster="monster" />
        <MonsterLoadouts :monster-id="monster.id" />
      </template>

      <!-- 素材 -->
      <template v-else-if="tab === 'materials'">
        <UiSegmented v-if="rankOptions.length > 1" v-model="rank" :options="rankOptions" label="ランク" />
        <section v-for="t in rewardTables" :key="t.label" class="group">
          <SectionTitle tag="h3"><template #title>{{ t.label }}</template></SectionTitle>
          <ul class="list">
            <li v-for="e in t.entries" :key="e.itemId">
              <RouterLink :to="`/item/${e.itemId}`" class="line link">
                <span class="name">{{ itemName.get(e.itemId) ?? e.itemId }}<template v-if="e.num > 1"> ×{{ e.num }}</template></span>
                <span class="num">{{ e.prob }}%</span>
              </RouterLink>
            </li>
          </ul>
        </section>
        <section v-if="rank === 'master' && anomalyBands.length" class="group">
          <SectionTitle><template #title>傀異討究（剥ぎ取り・部位破壊の傀異化素材）</template></SectionTitle>
          <ul class="list">
            <li v-for="a in anomalyBands" :key="`${a.lvMin}-${a.special}`">
              <RouterLink v-if="a.carve" :to="`/item/${a.carve.itemId}`" class="line link">
                <span class="name">{{ a.special ? '特別個体' : `Lv${a.lvMin}〜${a.lvMax}` }}</span>
                <span class="detail">{{ itemName.get(a.carve.itemId) }}</span>
                <span class="num">{{ a.carve.prob }}%</span>
              </RouterLink>
            </li>
          </ul>
        </section>
      </template>

      <!-- メモ -->
      <MonsterNote v-else-if="tab === 'memo'" :monster-id="monster.id" />

      <!-- クエスト -->
      <template v-else>
        <p v-if="!questGroups.length" class="sub">このモンスターが出るクエストはありません。</p>
        <section v-for="g in questGroups" :key="g.c" class="group">
          <SectionTitle><template #title>{{ QUEST_CATEGORY_LABEL[g.c] }}</template></SectionTitle>
          <ul class="list">
            <li v-for="q in g.list" :key="q.no">
              <RouterLink :to="`/quest/${q.no}`" class="line link">
                <span class="star">★{{ q.star }}</span>
                <span class="name">{{ q.name }}</span>
                <span class="detail">{{ q.mapName ?? '' }}</span>
                <UiBadge v-if="q.monsterIds.length === 1" variant="accent">単体</UiBadge>
              </RouterLink>
            </li>
          </ul>
        </section>
      </template>
    </template>
  </main>
</template>

<style scoped>
.body { flex: 1; overflow-y: auto; padding: 16px var(--gutter) 48px; display: flex; flex-direction: column; gap: var(--sp-item); max-width: 860px; }
.alias { margin: 0; font-size: 13px; color: var(--text-sub); }
.group { display: flex; flex-direction: column; gap: var(--sp-item); margin-top: var(--sp-item); }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.note { margin: 0; font-size: 12px; color: var(--text-sub); }

.elements { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
.elements li {
  display: flex; flex-direction: column; align-items: center; gap: var(--sp-line); padding: 12px 4px;
  background: var(--card); border: var(--card-border); border-radius: var(--radius-m);
}
.elements li.strong { border-color: var(--accent-edge); background: var(--card-hi); }
.el-name { font-size: 18px; font-weight: 700; color: var(--card-text); }
.dots { display: inline-flex; gap: 3px; }
.dots i { width: 8px; height: 8px; border-radius: 50%; background: var(--border-strong); }
.dots i.on { background: var(--accent); }
.num { font-size: 14px; font-weight: 700; color: var(--card-text); display: inline-flex; align-items: baseline; gap: 6px; white-space: nowrap; }
.part { font-size: 11px; font-weight: 400; color: var(--card-sub); }

.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.card { padding: 12px 14px; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); display: flex; flex-direction: column; gap: var(--sp-line); }
.card-title { margin: 0; font-size: 12px; font-weight: 700; color: var(--accent-ink); }
.card .line { margin: 0; padding: 0; min-height: 0; }

.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list li + li { border-top: 1px solid var(--border-weak); }
.line { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 6px 14px; color: var(--card-text); text-decoration: none; font-size: 14px; flex-wrap: wrap; }
.line.link:hover { background: var(--card-hi); }
.line .name { flex: 1; min-width: 8em; }
.line .detail { font-size: 12px; color: var(--card-sub); }
.list .num { margin-left: auto; }
.star { font-size: 12px; font-weight: 700; color: var(--accent-ink); width: 2.4em; }
.badges { display: flex; flex-wrap: wrap; gap: 6px; }

@media (max-width: 640px) {
  .elements { gap: 4px; }
  .el-name { font-size: 16px; }
  .cards { gap: 6px; }
  .card { padding: 10px; }
  .card .line { font-size: 13px; gap: 6px; }
}
</style>
