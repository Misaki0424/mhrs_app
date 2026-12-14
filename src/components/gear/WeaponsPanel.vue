<script setup lang="ts">
// 手持ちの武器：強化の流れで「ここまで持ってる」を1回押す（それより前も持っている扱い）
import { computed, onMounted, ref, shallowRef } from 'vue'
import { UiButton, UiSegmented } from '@/components/ui'
import WishButton from './WishButton.vue'
import { useHoldingsStore } from '@/stores/holdings'
import { loadWeapons } from '@/data/load'
import { ELEMENT_LABEL, WEAPON_TYPES, type Rank, type Weapon, type WeaponType } from '@/data/types'
import { ownedWeaponIds, weaponTree } from '@/lib/gear'
import { slotLabel } from '@/lib/charm'
import { normalizeQuery } from '@/lib/search'

const store = useHoldingsStore()
const weapons = shallowRef<Weapon[]>([])
const ready = ref(false)
onMounted(async () => {
  weapons.value = await loadWeapons()
  // 持っている武器があれば、その種類から
  const first = weapons.value.find((w) => store.weaponMarks.has(w.id))
  if (first) wtype.value = first.type
  ready.value = true
})

const wtype = ref<WeaponType>('GreatSword')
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
const PAGE = 60
const limit = ref(PAGE)
const weaponRank = (w: Weapon): Rank => (w.rare >= 8 ? 'master' : w.rare >= 4 ? 'high' : 'low')

const byId = computed(() => new Map(weapons.value.map((w) => [w.id, w])))
const owned = computed(() => ownedWeaponIds(store.weaponMarks, byId.value))
const tree = computed(() => weaponTree(weapons.value.filter((w) => w.type === wtype.value)))
const rows = computed(() => {
  const q = normalizeQuery(query.value)
  return tree.value.filter(({ weapon: w }) => {
    if (q ? !normalizeQuery(w.name).includes(q) : weaponRank(w) !== rank.value) return false
    return show.value === 'all' || owned.value.has(w.id)
  })
})
const typeCount = computed(() => {
  const m = new Map<WeaponType, number>()
  for (const id of store.weaponMarks) {
    const w = byId.value.get(id)
    if (w) m.set(w.type, (m.get(w.type) ?? 0) + 1)
  }
  return m
})
const elementText = (w: Weapon) => w.elements.map((e) => `${ELEMENT_LABEL[e.type]}${e.val}`).join('・')
const state = (w: Weapon) => (store.weaponMarks.has(w.id) ? 'mark' : owned.value.has(w.id) ? 'implied' : 'none')
</script>

<template>
  <div class="panel">
    <div class="tools">
      <select v-model="wtype" class="input type" aria-label="武器の種類" @change="limit = PAGE">
        <option v-for="t in WEAPON_TYPES" :key="t.key" :value="t.key">{{ t.label }}{{ typeCount.get(t.key) ? `（${typeCount.get(t.key)}）` : '' }}</option>
      </select>
      <input v-model="query" class="input filter" type="search" placeholder="武器の名前" aria-label="武器の名前でしぼる" @input="limit = PAGE" />
      <UiSegmented v-if="!query" v-model="rank" :options="rankOptions" label="ランク" />
      <UiSegmented v-model="show" :options="showOptions" label="表示する武器" />
    </div>
    <p class="sub">持っている武器の、強化の一番先を1回押してください。それより前の武器も持っている扱いになります。</p>
    <p v-if="store.actionError" class="error" role="alert">{{ store.actionError }}</p>

    <p v-if="!ready" class="sub" role="status">読み込み中…</p>
    <p v-else-if="!rows.length" class="sub">{{ show === 'owned' ? 'この種類の武器はまだ持っていません。' : '見つかりませんでした。' }}</p>
    <ul v-else class="list">
      <li v-for="r in rows.slice(0, limit)" :key="r.weapon.id" class="row" :class="state(r.weapon)" :style="{ '--depth': query ? 0 : Math.min(r.depth, 6) }">
        <span class="main">
          <RouterLink :to="`/weapon/${r.weapon.id}`" class="name">{{ r.weapon.name }}</RouterLink>
          <span class="detail">
            レア{{ r.weapon.rare }}・攻撃{{ r.weapon.atk }}<template v-if="r.weapon.crit">・会心{{ r.weapon.crit }}%</template><template v-if="r.weapon.elements.length">・{{ elementText(r.weapon) }}</template>・スロット {{ slotLabel(r.weapon.slots) }}
          </span>
        </span>
        <button
          type="button"
          class="own-btn"
          :class="state(r.weapon)"
          :aria-pressed="state(r.weapon) === 'mark'"
          :aria-label="`${r.weapon.name}：ここまで持ってる`"
          @click="store.toggleWeapon(r.weapon.id)"
        >{{ state(r.weapon) === 'mark' ? '✓ ここまで' : state(r.weapon) === 'implied' ? '持ってる' : 'ここまで' }}</button>
        <WishButton kind="weapon" :target-id="r.weapon.id" :name="r.weapon.name" />
      </li>
    </ul>
    <UiButton v-if="rows.length > limit" @click="limit += PAGE">もっと見る（あと {{ rows.length - limit }}）</UiButton>
  </div>
</template>

<style scoped>
.panel { display: flex; flex-direction: column; gap: var(--sp-item); }
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.type { flex: 0 1 200px; }
.filter { flex: 1; min-width: 160px; max-width: 360px; }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.error { margin: 0; font-size: 13px; color: var(--danger-text); }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.row {
  display: flex; align-items: center; gap: 8px; min-height: 52px; color: var(--card-text);
  padding: 6px 6px 6px calc(14px + var(--depth) * 6px);
}
.row + .row { border-top: 1px solid var(--border-weak); }
.main { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.name { font-size: 14px; color: inherit; }
.row.mark .name { font-weight: 700; }
.detail { font-size: 12px; color: var(--card-sub); }
.own-btn {
  flex: none; min-width: 84px; min-height: 36px; padding: 0 10px; border-radius: var(--radius-s); border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 12px; cursor: pointer;
}
.own-btn.mark { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 700; }
.own-btn.implied { border-color: var(--success); color: var(--success); }
</style>
