<script setup lang="ts">
// 武器・防具・護石を選ぶ（画面いっぱいに開く）
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { UiSegmented } from '@/components/ui'
import { loadArmor, loadWeapons } from '@/data/load'
import { ARMOR_PART_LABEL, WEAPON_TYPES, type ArmorPiece, type Rank, type Weapon, type WeaponType } from '@/data/types'
import { slotLabel, type Charm } from '@/lib/charm'
import { normalizeQuery } from '@/lib/search'
import type { SlotSource } from '@/lib/build'
import { applyAugment, type Augment } from '@/lib/gear'

const props = defineProps<{
  kind: SlotSource
  current: string | null
  charms: Charm[]
  skillName: ReadonlyMap<string, string>
  /** 武器の種類（前に選んだもの） */
  weaponType: WeaponType | null
  /** 持っている防具（傀異錬成の分つき） */
  ownedArmor: ReadonlyMap<string, Augment>
  /** 持っている武器（強化前も含む） */
  ownedWeapons: ReadonlySet<string>
}>()
const emit = defineEmits<{ pick: [id: string | null]; close: [] }>()

const title = computed(() =>
  props.kind === 'weapon' ? '武器を選ぶ' : props.kind === 'charm' ? '護石を選ぶ' : `${ARMOR_PART_LABEL[props.kind]}の防具を選ぶ`,
)

const query = ref('')
const rank = ref<Rank>('master')
const rankOptions: { value: Rank; label: string }[] = [
  { value: 'master', label: 'マスター' },
  { value: 'high', label: '上位' },
  { value: 'low', label: '下位' },
]
const wtype = ref<WeaponType>(props.weaponType ?? 'GreatSword')
/** 持っているものだけ出す（持っているものがあれば、はじめからこちら） */
const onlyOwned = ref(false)
const ownOptions = [
  { value: 'owned' as const, label: '持っている' },
  { value: 'all' as const, label: 'すべて' },
]
const ownMode = computed({
  get: () => (onlyOwned.value ? 'owned' : 'all'),
  set: (v: 'owned' | 'all') => (onlyOwned.value = v === 'owned'),
})

const pieces = shallowRef<(ArmorPiece & { rank: Rank })[]>([])
const weapons = shallowRef<Weapon[]>([])
const loading = ref(true)
const searchBox = ref<HTMLInputElement | null>(null)

onMounted(async () => {
  document.addEventListener('keydown', onKey)
  document.body.style.overflow = 'hidden'
  if (props.kind === 'weapon') {
    weapons.value = await loadWeapons()
    const cur = weapons.value.find((w) => w.id === props.current)
    const firstOwned = weapons.value.find((w) => props.ownedWeapons.has(w.id))
    if (cur) wtype.value = cur.type
    else if (firstOwned && !props.weaponType) wtype.value = firstOwned.type
    onlyOwned.value = props.ownedWeapons.size > 0
  } else if (props.kind !== 'charm') {
    const part = props.kind
    const series = await loadArmor()
    pieces.value = series.flatMap((s) =>
      s.pieces.filter((p) => p.part === part).map((p) => ({ ...applyAugment(p, props.ownedArmor.get(p.id)), rank: s.rank })),
    )
    const cur = pieces.value.find((p) => p.id === props.current)
    if (cur) rank.value = cur.rank
    onlyOwned.value = pieces.value.some((p) => props.ownedArmor.has(p.id))
  }
  loading.value = false
  await nextTick()
  searchBox.value?.focus({ preventScroll: true })
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
})
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

const weaponRank = (w: Weapon): Rank => (w.rare >= 8 ? 'master' : w.rare >= 4 ? 'high' : 'low')
const skillsText = (skills: { skillId: string; lv: number }[]) =>
  skills.map((s) => `${props.skillName.get(s.skillId) ?? s.skillId}${s.lv}`).join('・')

interface Row {
  id: string
  name: string
  sub: string
  slots: string
  owned: boolean
}
const LIMIT = 80
const rows = computed<Row[]>(() => {
  const q = normalizeQuery(query.value)
  const match = (name: string) => !q || normalizeQuery(name).includes(q)
  if (props.kind === 'charm')
    return props.charms
      .filter((c) => match([c.skill1Id, c.skill2Id].map((id) => (id ? props.skillName.get(id) ?? '' : '')).join(' ')))
      .map((c) => ({
        id: c.id,
        name: skillsText([{ skillId: c.skill1Id, lv: c.skill1Lv }, ...(c.skill2Id ? [{ skillId: c.skill2Id, lv: c.skill2Lv ?? 0 }] : [])]),
        sub: c.memo,
        slots: slotLabel(c.slots),
        owned: false,
      }))
  if (props.kind === 'weapon')
    return weapons.value
      .filter((w) => w.type === wtype.value && (onlyOwned.value ? props.ownedWeapons.has(w.id) && match(w.name) : q ? match(w.name) : weaponRank(w) === rank.value))
      .sort((a, b) => b.rare - a.rare || b.atk - a.atk)
      .slice(0, LIMIT)
      .map((w) => ({
        id: w.id,
        name: w.name,
        sub: `攻撃${w.atk}${w.crit ? `・会心${w.crit}%` : ''}・レア${w.rare}`,
        slots: slotLabel(w.slots),
        owned: props.ownedWeapons.has(w.id),
      }))
  return pieces.value
    .filter((p) =>
      onlyOwned.value
        ? props.ownedArmor.has(p.id) && (match(p.name) || match(skillsText(p.skills)))
        : q
          ? match(p.name) || match(skillsText(p.skills))
          : p.rank === rank.value,
    )
    .sort((a, b) => b.rare - a.rare || b.def - a.def)
    .slice(0, LIMIT)
    .map((p) => ({ id: p.id, name: p.name, sub: skillsText(p.skills), slots: slotLabel(p.slots), owned: props.ownedArmor.has(p.id) }))
})
</script>

<template>
  <Teleport to="body">
    <div class="sheet" role="dialog" aria-modal="true" :aria-label="title">
      <header class="head">
        <h2>{{ title }}</h2>
        <button type="button" class="close" aria-label="閉じる" @click="emit('close')">✕</button>
      </header>
      <div class="filters">
        <input
          ref="searchBox"
          v-model="query"
          class="input"
          type="search"
          :placeholder="kind === 'charm' ? 'スキルでしぼる' : kind === 'weapon' ? '武器の名前' : '名前かスキル'"
          :aria-label="kind === 'charm' ? 'スキルでしぼる' : '名前でさがす'"
        />
        <select v-if="kind === 'weapon'" v-model="wtype" class="input" aria-label="武器の種類">
          <option v-for="t in WEAPON_TYPES" :key="t.key" :value="t.key">{{ t.label }}</option>
        </select>
        <UiSegmented v-if="kind !== 'charm'" v-model="ownMode" :options="ownOptions" label="持っているものだけ" />
        <UiSegmented v-if="kind !== 'charm' && !query && !onlyOwned" v-model="rank" :options="rankOptions" label="ランク" />
      </div>

      <div class="list-wrap">
        <p v-if="loading" class="sub" role="status">読み込み中…</p>
        <template v-else>
          <button v-if="current" type="button" class="row remove" @click="emit('pick', null)">外す</button>
          <p v-if="kind === 'charm' && !charms.length" class="sub">
            護石がまだありません。<RouterLink to="/holdings?tab=charms">手持ち › 護石</RouterLink>から入れてください。
          </p>
          <p v-else-if="!rows.length" class="sub">
            <template v-if="onlyOwned">持っているものにありません。「すべて」から選ぶか、<RouterLink :to="`/holdings?tab=${kind === 'weapon' ? 'weapons' : 'armor'}`">手持ち</RouterLink>で入れてください。</template>
            <template v-else>見つかりません</template>
          </p>
          <ul class="list">
            <li v-for="r in rows" :key="r.id">
              <button type="button" class="row" :class="{ on: r.id === current }" :aria-pressed="r.id === current" @click="emit('pick', r.id)">
                <span class="main">
                  <span class="name">{{ r.name }}<span v-if="r.owned && !onlyOwned" class="own">持ってる</span></span>
                  <span v-if="r.sub" class="detail">{{ r.sub }}</span>
                </span>
                <span class="slots" :aria-label="`スロット ${r.slots}`">{{ r.slots }}</span>
              </button>
            </li>
          </ul>
          <p v-if="rows.length >= LIMIT" class="sub">多いので {{ LIMIT }} 件まで出しています。名前でしぼってください。</p>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.sheet {
  position: fixed; inset: 0; z-index: 50; background: var(--bg); display: flex; flex-direction: column;
  max-width: 720px; margin: 0 auto;
}
.head { display: flex; align-items: center; justify-content: space-between; padding: 12px var(--gutter); border-bottom: 1px solid var(--border-weak); }
.head h2 { margin: 0; font-size: 17px; }
.close { width: 44px; height: 44px; border: none; background: transparent; color: var(--text); font-size: 18px; cursor: pointer; }
.filters { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px var(--gutter); }
.filters .input { flex: 1 1 200px; }
.list-wrap { flex: 1; overflow-y: auto; padding: 0 var(--gutter) 32px; display: flex; flex-direction: column; gap: 8px; }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list:empty { display: none; }
.list li + li { border-top: 1px solid var(--border-weak); }
.row {
  width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 14px; min-height: 52px;
  border: none; background: transparent; color: var(--card-text); text-align: left; font-size: 14px; cursor: pointer;
}
.row:hover { background: var(--card-hi); }
.row.on { background: var(--card-hi); font-weight: 700; box-shadow: inset 3px 0 0 var(--accent); }
.row.remove { background: var(--btn2-bg); border: 1px solid var(--btn2-border); border-radius: var(--radius-m); color: var(--btn2-text); justify-content: center; font-weight: 700; }
.main { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.detail { font-size: 12px; color: var(--card-sub); }
.slots { font-size: 15px; font-weight: 700; white-space: nowrap; }
.own { margin-left: 6px; font-size: 11px; font-weight: 400; padding: 1px 6px; border-radius: 999px; border: 1px solid var(--success); color: var(--success); }
</style>
