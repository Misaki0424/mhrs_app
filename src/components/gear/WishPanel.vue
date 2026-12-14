<script setup lang="ts">
// 欲しいもの：足りない素材と、どこで手に入るか。素材は「持ってる」にチェックするだけ（数は数えない）
import { computed, onMounted, ref, shallowRef } from 'vue'
import { SectionTitle, UiSegmented } from '@/components/ui'
import { useHoldingsStore } from '@/stores/holdings'
import { loadArmor, loadDecorations, loadGathering, loadItems, loadMonsters, loadWeapons } from '@/data/load'
import { RANK_LABEL, type ArmorPiece, type Decoration, type GatheringMap, type Item, type Monster, type Weapon } from '@/data/types'
import { neededMaterials, ownedWeaponIds, wishMaterials, type Wish, type WishKind } from '@/lib/gear'
import { anomalySources, gatheringSources, monsterSources } from '@/lib/item-sources'

const store = useHoldingsStore()
const armor = shallowRef(new Map<string, ArmorPiece>())
const weapons = shallowRef(new Map<string, Weapon>())
const decorations = shallowRef(new Map<string, Decoration>())
const items = shallowRef(new Map<string, Item>())
const monsters = shallowRef<Monster[]>([])
const maps = shallowRef<GatheringMap[]>([])
const ready = ref(false)
onMounted(async () => {
  const [a, w, d, i] = await Promise.all([loadArmor(), loadWeapons(), loadDecorations(), loadItems()])
  armor.value = new Map(a.flatMap((s) => s.pieces.map((p) => [p.id, p] as const)))
  weapons.value = new Map(w.map((x) => [x.id, x]))
  decorations.value = new Map(d.map((x) => [x.id, x]))
  items.value = new Map(i.map((x) => [x.id, x]))
  ready.value = true
  // 入手先は少し大きいので、あとから
  const [m, g] = await Promise.all([loadMonsters(), loadGathering()])
  monsters.value = m
  maps.value = g
})

const KIND_LABEL: Record<WishKind, string> = { armor: '防具', weapon: '武器', deco: '珠' }
const owned = computed(() => ownedWeaponIds(store.weaponMarks, weapons.value))
const entries = computed(() =>
  store.wishes
    .map((w) => ({ wish: w, info: wishMaterials(w, { armor: armor.value, weapons: weapons.value, decorations: decorations.value, ownedWeapons: owned.value }) }))
    .filter((e): e is { wish: Wish; info: NonNullable<typeof e.info> } => !!e.info),
)
const isOwned = (w: Wish) => (w.kind === 'armor' ? store.armor.has(w.targetId) : w.kind === 'weapon' ? owned.value.has(w.targetId) : (store.decos.get(w.targetId) ?? 0) > 0)
const pending = computed(() => entries.value.filter((e) => !isOwned(e.wish)))
const materials = computed(() => neededMaterials(pending.value.map((e) => ({ name: e.info.name, materials: e.info.materials }))))
const show = ref<'need' | 'all'>('need')
const showOptions = [
  { value: 'need' as const, label: 'まだのもの' },
  { value: 'all' as const, label: 'すべて' },
]
const shownMaterials = computed(() => {
  const list = show.value === 'need' ? materials.value.filter((m) => !store.checked.has(m.key)) : materials.value
  return [...list].sort((a, b) => Number(store.checked.has(a.key)) - Number(store.checked.has(b.key)))
})
const leftKinds = computed(() => materials.value.filter((m) => !store.checked.has(m.key)).length)

/** どこで手に入るかの一言（一番出やすいところ） */
function hint(itemId: string): string {
  if (!monsters.value.length) return ''
  const ms = monsterSources(itemId, monsters.value).sort((a, b) => b.prob - a.prob)
  if (ms[0]) return `${ms[0].monsterName}（${RANK_LABEL[ms[0].rank]}・${ms[0].label} ${ms[0].prob}%）${ms.length > 1 ? ` ほか${new Set(ms.map((x) => x.monsterId)).size - 1}体` : ''}`
  const an = anomalySources(itemId, monsters.value).sort((a, b) => b.prob - a.prob)
  if (an[0]) return `${an[0].monsterName}（傀異討究 Lv${an[0].lvMin}〜 ${an[0].prob}%）`
  const g = gatheringSources(itemId, maps.value)
  if (g[0]) return `採取：${[...new Set(g.map((x) => x.mapName))].slice(0, 3).join('・')}`
  return ''
}
const nameOf = (m: { itemId: string | null; category: string | null }) => (m.itemId ? items.value.get(m.itemId)?.name ?? m.itemId : `${m.category}（どれでも）`)
function stepText(steps: { weapon: Weapon; how: 'craft' | 'upgrade' }[]): string {
  const first = steps[0]
  // 持っている武器から強化する時は、その武器の名前から
  const from = first?.how === 'upgrade' && first.weapon.upgradeFrom ? weapons.value.get(first.weapon.upgradeFrom)?.name : null
  const text = steps.map((s) => `${s.how === 'craft' ? '生産' : '強化'}：${s.weapon.name}`).join(' → ')
  return from ? `持っている ${from} から → ${text}` : text
}
</script>

<template>
  <div class="panel">
    <p v-if="store.actionError" class="error" role="alert">{{ store.actionError }}</p>
    <p v-if="!ready" class="sub" role="status">読み込み中…</p>
    <p v-else-if="!entries.length" class="sub">
      まだ欲しいものがありません。防具・武器・珠のタブで、しおりの印を押すと入ります。
    </p>
    <template v-else>
      <section class="group">
        <SectionTitle><template #title>欲しいもの（{{ entries.length }}）</template></SectionTitle>
        <ul class="list">
          <li v-for="e in entries" :key="e.wish.id" class="wish" :class="{ done: isOwned(e.wish) }">
            <span class="main">
              <span class="name"><span class="kind">{{ KIND_LABEL[e.wish.kind] }}</span>{{ e.info.name }}</span>
              <span v-if="isOwned(e.wish)" class="detail ok">持っています</span>
              <span v-else-if="e.info.steps.length" class="detail">{{ stepText(e.info.steps) }}</span>
              <span v-else-if="!e.info.materials.length" class="detail">素材のデータがありません（イベント・特典など）</span>
            </span>
            <button type="button" class="x" :aria-label="`${e.info.name}を欲しいものから外す`" @click="store.removeWish(e.wish.id)">✕</button>
          </li>
        </ul>
      </section>

      <section class="group">
        <SectionTitle>
          <template #title>いる素材</template>
          <span class="sub">あと {{ leftKinds }} 種類</span>
        </SectionTitle>
        <UiSegmented v-model="show" :options="showOptions" label="表示する素材" />
        <p v-if="!shownMaterials.length" class="sub">{{ materials.length ? '全部そろいました。' : 'いる素材はありません。' }}</p>
        <ul v-else class="list">
          <li v-for="m in shownMaterials" :key="m.key" class="mat" :class="{ checked: store.checked.has(m.key) }">
            <label class="check">
              <input type="checkbox" :checked="store.checked.has(m.key)" :aria-label="`${nameOf(m)}を持ってる`" @change="store.toggleChecked(m.key)" />
            </label>
            <span class="main">
              <span class="name">
                <RouterLink v-if="m.itemId" :to="`/item/${m.itemId}`">{{ nameOf(m) }}</RouterLink>
                <template v-else>{{ nameOf(m) }}</template>
                <b class="num">{{ m.category && !m.itemId ? `${m.num}pt` : `×${m.num}` }}</b>
              </span>
              <span v-if="m.itemId && hint(m.itemId)" class="detail">{{ hint(m.itemId) }}</span>
              <span class="detail for">{{ m.for.join('・') }}</span>
            </span>
          </li>
        </ul>
        <p class="note">素材の数は数えません。そろったら「持ってる」にチェックしてください。</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.panel { display: flex; flex-direction: column; gap: var(--sp-item); }
.group { display: flex; flex-direction: column; gap: 8px; }
.sub, .note { margin: 0; font-size: 13px; color: var(--text-sub); }
.note { font-size: 12px; }
.error { margin: 0; font-size: 13px; color: var(--danger-text); }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list > li + li { border-top: 1px solid var(--border-weak); }
.wish, .mat { display: flex; align-items: center; gap: 8px; padding: 8px 8px 8px 14px; min-height: 52px; color: var(--card-text); }
.main { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.name { font-size: 14px; }
.kind { display: inline-block; margin-right: 6px; padding: 0 6px; border-radius: 999px; font-size: 11px; background: var(--border-weak); color: var(--card-sub); }
.detail { font-size: 12px; color: var(--card-sub); }
.ok { color: var(--success); }
.wish.done .name { color: var(--card-sub); }
.x { flex: none; width: 40px; height: 40px; border: none; background: transparent; color: var(--text-sub); cursor: pointer; font-size: 15px; }
.check { flex: none; display: grid; place-items: center; width: 36px; height: 36px; cursor: pointer; }
.check input { width: 22px; height: 22px; accent-color: var(--accent); cursor: pointer; }
.num { margin-left: 6px; }
.mat.checked .name, .mat.checked .num { color: var(--card-sub); text-decoration: line-through; }
.for { font-size: 11px; }
</style>
