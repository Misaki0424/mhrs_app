<script setup lang="ts">
// 手持ちの防具：シリーズごとに部位を押して「持ってる」。開くと傀異錬成と「欲しい」
import { computed, onMounted, ref, shallowRef } from 'vue'
import { UiButton, UiSegmented } from '@/components/ui'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import AugmentEditor from './AugmentEditor.vue'
import WishButton from './WishButton.vue'
import { useHoldingsStore } from '@/stores/holdings'
import { loadArmor, loadSearchIndex, loadSkills } from '@/data/load'
import { ARMOR_PARTS, ARMOR_PART_LABEL, type ArmorPiece, type ArmorSeries, type Rank } from '@/data/types'
import { applyAugment, isEmptyAugment, type Augment } from '@/lib/gear'
import { allSkillOptions, type CharmSkillOption } from '@/lib/charm-skills'
import { slotLabel } from '@/lib/charm'
import { normalizeQuery } from '@/lib/search'

const store = useHoldingsStore()
const series = shallowRef<ArmorSeries[]>([])
const skillName = shallowRef(new Map<string, string>())
const options = shallowRef<CharmSkillOption[]>([])
const ready = ref(false)
onMounted(async () => {
  const [a, s, index] = await Promise.all([loadArmor(), loadSkills(), loadSearchIndex()])
  series.value = a
  skillName.value = new Map(s.map((x) => [x.id, x.name]))
  options.value = allSkillOptions(s, index)
  ready.value = true
})

const query = ref('')
const rank = ref<Rank>('master')
const rankOptions: { value: Rank; label: string }[] = [
  { value: 'master', label: 'マスター' },
  { value: 'high', label: '上位' },
  { value: 'low', label: '下位' },
]
const show = ref<'all' | 'owned'>('all')
const showOptions = [
  { value: 'all' as const, label: 'すべて' },
  { value: 'owned' as const, label: '持っている' },
]
const PAGE = 30
const limit = ref(PAGE)

const skillsText = (p: ArmorPiece) => p.skills.map((s) => `${skillName.value.get(s.skillId) ?? s.skillId}${s.lv}`).join('・')
const shown = computed(() => {
  const q = normalizeQuery(query.value)
  return series.value.filter((s) => {
    if (!q && s.rank !== rank.value) return false
    if (show.value === 'owned' && !s.pieces.some((p) => store.armor.has(p.id))) return false
    return !q || normalizeQuery(s.name).includes(q) || s.pieces.some((p) => normalizeQuery(p.name).includes(q) || normalizeQuery(skillsText(p)).includes(q))
  })
})
const ownedCount = computed(() => store.armor.size)

const pieceOf = (s: ArmorSeries, part: (typeof ARMOR_PARTS)[number]) => s.pieces.find((p) => p.part === part) ?? null
const allOwned = (s: ArmorSeries) => s.pieces.every((p) => store.armor.has(p.id))

// 外すと傀異錬成の記録も消えるので、錬成がある時はたずねる
const askRemove = ref<{ ids: string[]; text: string } | null>(null)
function setOwned(ids: string[], on: boolean) {
  if (!on) {
    const withAug = ids.filter((id) => !isEmptyAugment(store.armor.get(id)))
    if (withAug.length) {
      askRemove.value = { ids, text: '傀異錬成の記録も消えます。' }
      return
    }
  }
  void store.setArmorOwned(ids, on)
}
function confirmRemove() {
  const r = askRemove.value
  askRemove.value = null
  if (r) void store.setArmorOwned(r.ids, false)
}
const toggleSeries = (s: ArmorSeries) => setOwned(s.pieces.map((p) => p.id), !allOwned(s))
const togglePiece = (p: ArmorPiece) => setOwned([p.id], !store.armor.has(p.id))

const open = ref(new Set<number>())
function toggleOpen(id: number) {
  const next = new Set(open.value)
  next.has(id) ? next.delete(id) : next.add(id)
  open.value = next
}
const editing = ref<string | null>(null)
const busy = ref(false)
async function saveAugment(p: ArmorPiece, a: Augment) {
  busy.value = true
  await store.setAugment(p.id, a)
  busy.value = false
  if (!store.actionError) editing.value = null
}
const viewPiece = (p: ArmorPiece) => applyAugment(p, store.armor.get(p.id))
</script>

<template>
  <div class="panel">
    <div class="tools">
      <input v-model="query" class="input filter" type="search" placeholder="防具・スキルでしぼる（ひらがなでOK）" aria-label="防具・スキルでしぼる" @input="limit = PAGE" />
      <UiSegmented v-if="!query" v-model="rank" :options="rankOptions" label="ランク" />
      <UiSegmented v-model="show" :options="showOptions" label="表示する防具" />
    </div>
    <p class="sub">{{ ownedCount }} 個を持っている。部位を押すと「持ってる」になります。</p>
    <p v-if="store.actionError" class="error" role="alert">{{ store.actionError }}</p>

    <p v-if="!ready" class="sub" role="status">読み込み中…</p>
    <p v-else-if="!shown.length" class="sub">{{ show === 'owned' ? 'まだ防具を持っていません。' : '見つかりませんでした。' }}</p>

    <ul v-else class="list">
      <li v-for="s in shown.slice(0, limit)" :key="s.id" class="series">
        <div class="head">
          <button type="button" class="title" :aria-expanded="open.has(s.id)" @click="toggleOpen(s.id)">
            <span class="caret" aria-hidden="true">{{ open.has(s.id) ? '▾' : '▸' }}</span>
            <span class="name">{{ s.name }}</span>
            <span class="count">{{ s.pieces.filter((p) => store.armor.has(p.id)).length }}/{{ s.pieces.length }}</span>
          </button>
          <button type="button" class="all" :class="{ on: allOwned(s) }" :aria-pressed="allOwned(s)" @click="toggleSeries(s)">
            {{ allOwned(s) ? '✓ 全部持ってる' : 'まとめて持ってる' }}
          </button>
        </div>
        <div class="parts" role="group" :aria-label="`${s.name}の部位`">
          <template v-for="part in ARMOR_PARTS" :key="part">
            <button
              v-if="pieceOf(s, part)"
              type="button"
              class="part"
              :class="{ on: store.armor.has(pieceOf(s, part)!.id), aug: !isEmptyAugment(store.armor.get(pieceOf(s, part)!.id)) }"
              :aria-pressed="store.armor.has(pieceOf(s, part)!.id)"
              :aria-label="`${pieceOf(s, part)!.name}を持ってる`"
              @click="togglePiece(pieceOf(s, part)!)"
            >{{ ARMOR_PART_LABEL[part] }}</button>
            <span v-else class="part none" aria-hidden="true">{{ ARMOR_PART_LABEL[part] }}</span>
          </template>
        </div>

        <ul v-if="open.has(s.id)" class="pieces">
          <li v-for="p in s.pieces" :key="p.id">
            <div class="piece">
              <span class="main">
                <span class="pname">{{ p.name }}<span v-if="!isEmptyAugment(store.armor.get(p.id))" class="tag">錬成</span></span>
                <span class="detail">{{ skillsText(viewPiece(p)) || 'スキルなし' }}・防御{{ viewPiece(p).def }}</span>
              </span>
              <span class="slots">{{ slotLabel(viewPiece(p).slots) }}</span>
              <WishButton kind="armor" :target-id="p.id" :name="p.name" />
            </div>
            <div class="piece-actions">
              <RouterLink :to="`/armor/${s.id}`" class="link">ページ</RouterLink>
              <button type="button" class="link" @click="togglePiece(p)">{{ store.armor.has(p.id) ? '持ってるを外す' : '持ってる' }}</button>
              <button v-if="store.armor.has(p.id) && s.rank === 'master'" type="button" class="link" @click="editing = editing === p.id ? null : p.id">傀異錬成</button>
            </div>
            <AugmentEditor
              v-if="editing === p.id"
              :piece="p"
              :augment="store.armor.get(p.id) ?? {}"
              :options="options"
              :skill-name="skillName"
              :busy="busy"
              @save="(a) => saveAugment(p, a)"
              @cancel="editing = null"
            />
          </li>
        </ul>
      </li>
    </ul>
    <UiButton v-if="shown.length > limit" @click="limit += PAGE">もっと見る（あと {{ shown.length - limit }}）</UiButton>

    <ConfirmDialog
      v-if="askRemove"
      title="「持ってる」を外しますか？"
      :text="askRemove.text"
      confirm-label="外す"
      @confirm="confirmRemove"
      @cancel="askRemove = null"
    />
  </div>
</template>

<style scoped>
.panel { display: flex; flex-direction: column; gap: var(--sp-item); }
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.filter { flex: 1; min-width: 200px; max-width: 420px; }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.error { margin: 0; font-size: 13px; color: var(--danger-text); }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.series { padding: 8px 14px 10px; display: flex; flex-direction: column; gap: 8px; color: var(--card-text); }
.series + .series { border-top: 1px solid var(--border-weak); }
.head { display: flex; align-items: center; gap: 8px; }
.title { flex: 1; display: flex; align-items: center; gap: 6px; min-height: 40px; border: none; background: transparent; color: inherit; font-size: 15px; font-weight: 700; text-align: left; cursor: pointer; padding: 0; }
.caret { width: 1em; color: var(--card-sub); }
.count { font-size: 12px; font-weight: 400; color: var(--card-sub); }
.all { flex: none; min-height: 32px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--btn2-border); background: var(--btn2-bg); color: var(--btn2-text); font-size: 12px; cursor: pointer; }
.all.on { border-color: var(--success); color: var(--success); font-weight: 700; }
.parts { display: flex; gap: 6px; }
.part {
  flex: 1; max-width: 64px; height: 40px; border-radius: var(--radius-s); border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 14px; font-weight: 700; cursor: pointer; display: grid; place-items: center;
}
.part.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.part.aug { box-shadow: inset 0 -4px 0 var(--accent-ink); }
.part.none { opacity: 0.25; cursor: default; }
.pieces { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.piece { display: flex; align-items: center; gap: 8px; }
.main { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pname { font-size: 14px; }
.tag { margin-left: 6px; font-size: 11px; padding: 1px 6px; border-radius: 999px; background: var(--accent); color: var(--on-accent); }
.detail { font-size: 12px; color: var(--card-sub); }
.slots { font-weight: 700; white-space: nowrap; }
.piece-actions { display: flex; gap: 16px; }
.link { border: none; background: transparent; padding: 4px 0; color: var(--accent-ink); font-size: 13px; text-decoration: underline; cursor: pointer; }
</style>
