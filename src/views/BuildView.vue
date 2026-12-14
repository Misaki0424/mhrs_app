<script setup lang="ts">
// 装備をくむ：武器・防具・護石を選び、欲しいスキルを選ぶと、持っている珠を自動ではめる
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PageHeader, SectionTitle, UiBadge, UiButton } from '@/components/ui'
import AccountButton from '@/components/AccountButton.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import SkillPicker from '@/components/holdings/SkillPicker.vue'
import EquipPicker from '@/components/build/EquipPicker.vue'
import { useHoldingsStore } from '@/stores/holdings'
import { useLoadoutsStore } from '@/stores/loadouts'
import { loadArmor, loadDecorations, loadMonsters, loadSearchIndex, loadSkills, loadWeapons } from '@/data/load'
import { ARMOR_PARTS, ARMOR_PART_LABEL, WEAPON_TYPES, type ArmorPart, type ArmorPiece, type Decoration, type Monster, type SearchRow, type Skill, type Weapon } from '@/data/types'
import { advise, solve, sumSkills, type SlotSource } from '@/lib/build'
import { applyAugment, ownedWeaponIds } from '@/lib/gear'
import { collectSlots, draftProblems, equipmentSkills, MAX_MONSTERS, MAX_WANTS, moveWant, sameDraft, suggestName } from '@/lib/loadout'
import { slotLabel } from '@/lib/charm'
import { normalizeQuery } from '@/lib/search'
import { allSkillOptions, type CharmSkillOption } from '@/lib/charm-skills'

const route = useRoute()
const router = useRouter()
const holdings = useHoldingsStore()
const store = useLoadoutsStore()
const draft = computed(() => store.draft)

// ── ゲームデータ ──
const skills = shallowRef<Skill[]>([])
const decorations = shallowRef<Decoration[]>([])
const armorById = shallowRef(new Map<string, ArmorPiece>())
const weaponById = shallowRef(new Map<string, Weapon>())
const monsters = shallowRef<Monster[]>([])
const searchIndex = shallowRef<SearchRow[]>([])
const ready = ref(false)

async function ensureWeapons() {
  if (weaponById.value.size) return
  weaponById.value = new Map((await loadWeapons()).map((w) => [w.id, w]))
}
async function ensureMonsters() {
  if (monsters.value.length) return
  monsters.value = (await loadMonsters()).filter((m) => m.large)
}

onMounted(async () => {
  const [s, d, a, index] = await Promise.all([loadSkills(), loadDecorations(), loadArmor(), loadSearchIndex(), holdings.load(), store.load()])
  skills.value = s
  decorations.value = d
  armorById.value = new Map(a.flatMap((x) => x.pieces.map((p) => [p.id, p] as const)))
  searchIndex.value = index
  applyQuery()
  await Promise.all([draft.value.weaponId ? ensureWeapons() : null, draft.value.monsterIds.length ? ensureMonsters() : null])
  ready.value = true
})

// /build?id=… で保存したセットを開く。/build?monster=… でそのモンスター用に新しく作る
function applyQuery() {
  const id = typeof route.query.id === 'string' ? route.query.id : null
  const monster = typeof route.query.monster === 'string' ? route.query.monster : null
  if (id) {
    const l = store.list.find((x) => x.id === id)
    if (l) store.open(l)
  } else if (monster && /^[0-9]{3}_[0-9]{2}$/.test(monster)) {
    const d = draft.value
    if (!(d.id === null && d.monsterIds.length === 1 && d.monsterIds[0] === monster)) store.startNew([monster])
  }
  if (id || monster) void router.replace({ query: {} })
}

const skillName = computed(() => new Map(skills.value.map((s) => [s.id, s.name])))
const maxLevel = computed(() => new Map(skills.value.map((s) => [s.id, s.maxLevel])))
const decoById = computed(() => new Map(decorations.value.map((d) => [d.id, d])))
const monsterName = computed(() => new Map(monsters.value.map((m) => [m.id, m.name])))

// ── 選んでいる装備 ──
const ownedWeapons = computed(() => ownedWeaponIds(holdings.weaponMarks, weaponById.value))
const weapon = computed(() => (draft.value.weaponId ? weaponById.value.get(draft.value.weaponId) ?? null : null))
const armor = computed(() =>
  Object.fromEntries(
    ARMOR_PARTS.map((p) => {
      const id = draft.value.armor[p]
      const piece = id ? armorById.value.get(id) : undefined
      // 傀異錬成した防具は、錬成後のスロット・スキルで計算する
      return [p, piece ? applyAugment(piece, holdings.armor.get(piece.id)) : null]
    }),
  ) as Record<
    ArmorPart,
    ArmorPiece | null
  >,
)
const charm = computed(() => holdings.charms.find((c) => c.id === draft.value.charmId) ?? null)

// ── 計算 ──
const input = computed(() => ({
  slots: collectSlots(weapon.value, armor.value, charm.value),
  base: sumSkills(equipmentSkills(armor.value, charm.value)),
  wants: draft.value.wants,
  decorations: decorations.value,
  owned: holdings.decos,
  maxLevel: maxLevel.value,
}))
const result = computed(() => solve(input.value))
const advice = computed(() => advise(input.value, result.value))

/** スロットごとに、はめた珠 */
const slotView = computed(() => {
  const placed = new Map(result.value.placements.map((p) => [`${p.slot.source}:${p.slot.index}`, p.decoId]))
  const view = (source: SlotSource, slots: readonly number[]) =>
    slots
      .map((lv, index) => ({ lv, index }))
      .filter((s) => s.lv > 0)
      .map((s) => {
        const id = placed.get(`${source}:${s.index}`)
        return { lv: s.lv, deco: id ? decoById.value.get(id)?.name ?? id : null }
      })
  return {
    weapon: view('weapon', weapon.value?.slots ?? []),
    ...Object.fromEntries(ARMOR_PARTS.map((p) => [p, view(p, armor.value[p]?.slots ?? [])])),
    charm: view('charm', charm.value?.slots ?? []),
  } as Record<SlotSource, { lv: number; deco: string | null }[]>
})

/** スキルの合計（装備＋護石＋珠）。欲しいスキル以外も出す */
const totals = computed(() => {
  const sum = new Map(input.value.base)
  for (const p of result.value.placements) {
    const d = decoById.value.get(p.decoId)
    if (d) sum.set(d.skillId, (sum.get(d.skillId) ?? 0) + d.skillLv)
  }
  const wanted = new Set(draft.value.wants.map((w) => w.skillId))
  return [...sum]
    .filter(([id]) => !wanted.has(id))
    .map(([id, lv]) => ({ id, name: skillName.value.get(id) ?? id, lv, max: maxLevel.value.get(id) ?? lv }))
    .sort((a, b) => b.lv - a.lv || a.name.localeCompare(b.name, 'ja'))
})
const shortageText = (reason: 'decos' | 'slots' | 'none') =>
  reason === 'decos' ? '珠が足りない' : reason === 'slots' ? 'スロットが足りない' : '珠のないスキル'

// ── 装備を選ぶ ──
const picking = ref<SlotSource | null>(null)
const rows = computed(() => [
  { key: 'weapon' as SlotSource, label: '武器', name: weapon.value?.name ?? null, sub: weapon.value ? WEAPON_TYPES.find((t) => t.key === weapon.value!.type)?.label : '' },
  ...ARMOR_PARTS.map((p) => ({ key: p as SlotSource, label: ARMOR_PART_LABEL[p], name: armor.value[p]?.name ?? null, sub: skillsText(armor.value[p]?.skills ?? []) })),
  {
    key: 'charm' as SlotSource,
    label: '護石',
    name: charm.value ? skillsText([{ skillId: charm.value.skill1Id, lv: charm.value.skill1Lv }, ...(charm.value.skill2Id ? [{ skillId: charm.value.skill2Id, lv: charm.value.skill2Lv ?? 0 }] : [])]) : null,
    sub: charm.value ? `スロット ${slotLabel(charm.value.slots)}` : '',
  },
])
function skillsText(list: { skillId: string; lv: number }[]) {
  return list.map((s) => `${skillName.value.get(s.skillId) ?? s.skillId}${s.lv}`).join('・')
}
async function openPicker(k: SlotSource) {
  if (k === 'weapon') await ensureWeapons()
  picking.value = k
}
function onPick(id: string | null) {
  const k = picking.value
  picking.value = null
  if (!k) return
  if (k === 'weapon') draft.value.weaponId = id
  else if (k === 'charm') draft.value.charmId = id
  else draft.value.armor[k] = id
}
const pickerCurrent = computed(() => {
  const k = picking.value
  if (!k) return null
  return k === 'weapon' ? draft.value.weaponId : k === 'charm' ? draft.value.charmId : draft.value.armor[k]
})

// ── 欲しいスキル ──
const skillOptions = computed<CharmSkillOption[]>(() => allSkillOptions(skills.value, searchIndex.value))

const POPULAR = ['攻撃', '見切り', '弱点特効', '超会心', '挑戦者', '力の解放', '渾身', '匠', '業物', '回避性能', '体術', '耳栓', '風圧耐性', '耐震', '集中', '属性やられ耐性']
const suggestions = computed(() => {
  const have = new Set(draft.value.wants.map((w) => w.skillId))
  const byName = new Map(skills.value.map((s) => [s.name, s.id]))
  return POPULAR.map((n) => byName.get(n)).filter((id): id is string => !!id && !have.has(id))
})
const adding = ref<string | null>(null)
watch(adding, (id) => {
  if (!id) return
  adding.value = null
  if (draft.value.wants.some((w) => w.skillId === id) || draft.value.wants.length >= MAX_WANTS) return
  draft.value.wants.push({ skillId: id, lv: maxLevel.value.get(id) ?? 1 })
})
function setWantLv(i: number, delta: number) {
  const w = draft.value.wants[i]!
  w.lv = Math.max(1, Math.min(maxLevel.value.get(w.skillId) ?? 7, w.lv + delta))
}
const move = (i: number, d: -1 | 1) => (draft.value.wants = moveWant(draft.value.wants, i, d))
const removeWant = (i: number) => draft.value.wants.splice(i, 1)

// ── モンスター ──
const monsterQuery = ref('')
const monsterOpen = ref(false)
async function openMonsters() {
  await ensureMonsters()
  monsterOpen.value = true
}
const monsterCandidates = computed(() => {
  const q = normalizeQuery(monsterQuery.value)
  if (!q) return []
  return monsters.value
    .filter((m) => !draft.value.monsterIds.includes(m.id) && (normalizeQuery(m.name).includes(q) || normalizeQuery(m.alias ?? '').includes(q)))
    .slice(0, 8)
})
function addMonster(id: string) {
  if (draft.value.monsterIds.length >= MAX_MONSTERS) return
  draft.value.monsterIds.push(id)
  monsterQuery.value = ''
}
const removeMonster = (id: string) => (draft.value.monsterIds = draft.value.monsterIds.filter((x) => x !== id))

// ── 保存 ──
const saved = computed(() => (draft.value.id ? store.list.find((l) => l.id === draft.value.id) ?? null : null))
const dirty = computed(() => !saved.value || !sameDraft(saved.value, draft.value))
const isEmpty = computed(
  () => !draft.value.weaponId && ARMOR_PARTS.every((p) => !draft.value.armor[p]) && !draft.value.charmId && !draft.value.wants.length,
)
const busy = ref(false)
const error = ref('')
const notice = ref('')
async function save() {
  if (!draft.value.name.trim()) draft.value.name = suggestName(draft.value.monsterIds.map((id) => monsterName.value.get(id) ?? ''))
  const problems = draftProblems(draft.value)
  if (problems.length) {
    error.value = problems.join('。')
    return
  }
  busy.value = true
  error.value = ''
  try {
    await store.save()
    notice.value = '保存しました'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存できませんでした'
  } finally {
    busy.value = false
  }
}
watch(
  draft,
  () => {
    notice.value = ''
  },
  { deep: true },
)

// 新しく作る・開く（保存していない変更があれば、たずねる）
const pendingAction = ref<null | (() => void)>(null)
function guard(action: () => void) {
  if (dirty.value && !isEmpty.value) pendingAction.value = action
  else action()
}
function runPending() {
  const a = pendingAction.value
  pendingAction.value = null
  a?.()
}
const startNew = () => guard(() => store.startNew())
const openSaved = (id: string) =>
  guard(() => {
    const l = store.list.find((x) => x.id === id)
    if (l) store.open(l)
    if (l?.weaponId) void ensureWeapons()
    if (l?.monsterIds.length) void ensureMonsters()
  })
const askDelete = ref(false)
async function onDelete() {
  askDelete.value = false
  const id = draft.value.id
  if (!id) return
  busy.value = true
  try {
    await store.remove(id)
    notice.value = '消しました'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '消せませんでした'
  } finally {
    busy.value = false
  }
}
const loadError = computed(() => holdings.loadError || store.loadError)
const retry = () => Promise.all([holdings.load(), store.load()])
</script>

<template>
  <PageHeader title="装備をくむ"><AccountButton /></PageHeader>
  <main class="body">
    <div v-if="loadError" class="error-box" role="alert">
      <p>{{ loadError }}</p>
      <UiButton size="sm" @click="retry">もう一度読み込む</UiButton>
    </div>
    <p v-else-if="!ready" class="sub" role="status">読み込み中…</p>
    <template v-else>
      <!-- 保存したセット -->
      <div class="sets" role="group" aria-label="保存したセット">
        <button type="button" class="set" :class="{ on: !draft.id }" @click="startNew">＋ 新しく作る</button>
        <button
          v-for="l in store.list"
          :key="l.id"
          type="button"
          class="set"
          :class="{ on: draft.id === l.id }"
          :aria-pressed="draft.id === l.id"
          @click="openSaved(l.id)"
        >{{ l.name }}</button>
      </div>

      <label class="name-row">
        <span class="label">セットの名前</span>
        <input v-model="draft.name" class="input" type="text" maxlength="40" placeholder="例：レウス用・会心" />
      </label>

      <!-- 装備 -->
      <section class="group">
        <SectionTitle><template #title>装備</template></SectionTitle>
        <ul class="list">
          <li v-for="r in rows" :key="r.key">
            <button type="button" class="equip" @click="openPicker(r.key)">
              <span class="part">{{ r.label }}</span>
              <span class="main">
                <span v-if="r.name" class="name">{{ r.name }}</span>
                <span v-else class="empty">選ぶ</span>
                <span v-if="r.name && r.sub" class="detail">{{ r.sub }}</span>
                <span v-if="slotView[r.key].length" class="slots">
                  <span v-for="(s, i) in slotView[r.key]" :key="i" class="slot" :class="{ filled: s.deco }">
                    <b>{{ s.lv }}</b>{{ s.deco ?? '空き' }}
                  </span>
                </span>
              </span>
            </button>
          </li>
        </ul>
      </section>

      <!-- 欲しいスキル -->
      <section class="group">
        <SectionTitle><template #title>欲しいスキル</template></SectionTitle>
        <p class="note">上にあるスキルほど先に珠をはめます。</p>
        <ul v-if="draft.wants.length" class="list">
          <li v-for="(w, i) in result.wants" :key="w.skillId" class="want">
            <span class="main">
              <span class="name">{{ skillName.get(w.skillId) ?? w.skillId }}</span>
              <span class="detail">
                いま <b :class="w.got >= w.want ? 'ok' : 'ng'">Lv{{ w.got }}</b> / 欲しい Lv{{ w.want }}
                <template v-if="w.base">（装備で {{ w.base }}）</template>
              </span>
            </span>
            <span class="lv" role="group" :aria-label="`${skillName.get(w.skillId)}の欲しい Lv`">
              <button type="button" :disabled="draft.wants[i]!.lv <= 1" aria-label="Lv を下げる" @click="setWantLv(i, -1)">−</button>
              <span class="lv-num">{{ draft.wants[i]!.lv }}</span>
              <button type="button" :disabled="draft.wants[i]!.lv >= (maxLevel.get(w.skillId) ?? 7)" aria-label="Lv を上げる" @click="setWantLv(i, 1)">＋</button>
            </span>
            <span class="tools">
              <button type="button" :disabled="i === 0" aria-label="上へ" @click="move(i, -1)">↑</button>
              <button type="button" :disabled="i === draft.wants.length - 1" aria-label="下へ" @click="move(i, 1)">↓</button>
              <button type="button" aria-label="外す" @click="removeWant(i)">✕</button>
            </span>
          </li>
        </ul>
        <div v-if="draft.wants.length < MAX_WANTS" class="add-skill">
          <span class="label">スキルを足す</span>
          <SkillPicker
            v-model="adding"
            :options="skillOptions"
            :frequent="suggestions"
            label="欲しいスキルを足す"
            frequent-label="よく使うスキル（押すと足せます）"
            not-found="「{q}」というスキルはありません"
          />
        </div>
      </section>

      <!-- 結果 -->
      <section class="group">
        <SectionTitle>
          <template #title>結果</template>
          <UiBadge v-if="draft.wants.length" :variant="result.complete ? 'info' : 'warm'">{{ result.complete ? '全部そろいました' : 'まだ足りません' }}</UiBadge>
        </SectionTitle>
        <div v-if="advice.shortages.length" class="card warn">
          <p v-for="s in advice.shortages" :key="s.skillId">
            {{ skillName.get(s.skillId) }}：あと Lv{{ s.missingLv }}（{{ shortageText(s.reason) }}）
          </p>
          <p v-if="advice.needDecos.length" class="need">
            あれば届く珠：
            <span v-for="n in advice.needDecos" :key="n.decoId">{{ decoById.get(n.decoId)?.name }} ×{{ n.more }}</span>
          </p>
        </div>
        <p class="sub">
          空きスロット：
          <template v-if="result.freeSlots.length">{{ result.freeSlots.map((s) => s.lv).sort((a, b) => b - a).join('・') }}</template>
          <template v-else>なし</template>
          <template v-if="result.truncated">（組み合わせが多いので、途中までの計算です）</template>
        </p>
        <details v-if="totals.length" class="others">
          <summary>そのほかのスキル（{{ totals.length }}）</summary>
          <ul>
            <li v-for="t in totals" :key="t.id">{{ t.name }} Lv{{ Math.min(t.lv, t.max) }}<template v-if="t.lv > t.max">（{{ t.lv - t.max }} むだ）</template></li>
          </ul>
        </details>
        <p v-if="!holdings.decos.size" class="sub">
          珠をまだ入れていません。<RouterLink to="/holdings?tab=decos">手持ち › 珠</RouterLink>で持っている数を入れると、はめられます。
        </p>
      </section>

      <!-- モンスター -->
      <section class="group">
        <SectionTitle><template #title>このセットを使うモンスター</template></SectionTitle>
        <div class="chips">
          <span v-for="id in draft.monsterIds" :key="id" class="chip">
            <RouterLink :to="`/monster/${id}`">{{ monsterName.get(id) ?? id }}</RouterLink>
            <button type="button" :aria-label="`${monsterName.get(id) ?? id}を外す`" @click="removeMonster(id)">✕</button>
          </span>
          <button v-if="!monsterOpen && draft.monsterIds.length < MAX_MONSTERS" type="button" class="chip add" @click="openMonsters">＋ 足す</button>
        </div>
        <div v-if="monsterOpen" class="monster-add">
          <input v-model="monsterQuery" class="input" type="search" placeholder="モンスターの名前" aria-label="モンスターの名前" />
          <div v-if="monsterCandidates.length" class="chips">
            <button v-for="m in monsterCandidates" :key="m.id" type="button" class="chip pick" @click="addMonster(m.id)">{{ m.name }}</button>
          </div>
        </div>
      </section>

      <!-- 保存 -->
      <div class="actions">
        <UiButton variant="primary" :disabled="busy || !dirty" @click="save">{{ draft.id ? '上書き保存' : '保存する' }}</UiButton>
        <UiButton v-if="draft.id" variant="secondary" :disabled="busy" @click="askDelete = true">このセットを消す</UiButton>
        <span v-if="notice" class="notice" role="status">{{ notice }}</span>
        <span v-else-if="draft.id && dirty" class="sub">保存していない変更があります</span>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </template>

    <EquipPicker
      v-if="picking"
      :kind="picking"
      :current="pickerCurrent"
      :charms="holdings.charms"
      :owned-armor="holdings.armor"
      :owned-weapons="ownedWeapons"
      :skill-name="skillName"
      :weapon-type="weapon?.type ?? null"
      @pick="onPick"
      @close="picking = null"
    />
    <ConfirmDialog
      v-if="askDelete"
      title="このセットを消しますか？"
      text="消したセットは元に戻せません（手持ちの装備や珠は消えません）。"
      confirm-label="消す"
      @confirm="onDelete"
      @cancel="askDelete = false"
    />
    <ConfirmDialog
      v-if="pendingAction"
      title="保存していない変更があります"
      text="このまま進むと、いまの変更はなくなります。"
      confirm-label="変更を捨てる"
      @confirm="runPending"
      @cancel="pendingAction = null"
    />
  </main>
</template>

<style scoped>
.body { flex: 1; overflow-y: auto; padding: 16px var(--gutter) 48px; display: flex; flex-direction: column; gap: var(--sp-item); max-width: 860px; }
.sub, .note { margin: 0; font-size: 13px; color: var(--text-sub); }
.note { font-size: 12px; }
.error-box { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; color: var(--danger-text); font-size: 13px; }
.error-box p { margin: 0; }
.error { margin: 0; font-size: 13px; color: var(--danger-text); }
.notice { font-size: 13px; color: var(--success); }
.group { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }

.sets { flex: none; display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
.set {
  flex: none; min-height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 13px; white-space: nowrap; cursor: pointer;
}
.set.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 700; }
.name-row { display: flex; flex-direction: column; gap: 4px; }
.label { font-size: 13px; font-weight: 700; }

.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list > li + li { border-top: 1px solid var(--border-weak); }
.equip {
  width: 100%; display: flex; align-items: flex-start; gap: 12px; padding: 10px 14px; min-height: 52px;
  border: none; background: transparent; color: var(--card-text); text-align: left; font-size: 14px; cursor: pointer;
}
.equip:hover { background: var(--card-hi); }
.part { flex: none; width: 2.5em; font-size: 12px; font-weight: 700; color: var(--card-sub); padding-top: 2px; }
.main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.name { font-weight: 700; }
.empty { color: var(--accent-ink); text-decoration: underline; }
.detail { font-size: 12px; color: var(--card-sub); }
.slots { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
.slot {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px 2px 2px; border-radius: var(--radius-s);
  font-size: 12px; color: var(--card-sub); border: 1px dashed var(--border-weak);
}
.slot b { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 4px; background: var(--border-weak); color: var(--card-text); font-size: 11px; }
.slot.filled { border-style: solid; border-color: var(--accent); color: var(--card-text); }
.slot.filled b { background: var(--accent); color: var(--on-accent); }

.want { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 8px 14px; color: var(--card-text); font-size: 14px; }
.want .main { min-width: 9em; }
.ok { color: var(--success); }
.ng { color: var(--danger-text); }
.lv { display: inline-flex; align-items: center; gap: 4px; }
.lv button, .tools button {
  width: 36px; height: 36px; border-radius: var(--radius-s); border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 15px; cursor: pointer;
}
.lv button:disabled, .tools button:disabled { opacity: 0.35; cursor: default; }
.lv-num { min-width: 1.6em; text-align: center; font-weight: 700; font-size: 16px; }
.tools { display: inline-flex; gap: 4px; }
.add-skill { padding: 4px 0; display: flex; flex-direction: column; gap: 6px; }

.card { background: var(--card); border: var(--card-border); border-radius: var(--radius-m); padding: 10px 14px; font-size: 14px; color: var(--card-text); }
.card p { margin: 0; }
.card p + p { margin-top: 4px; }
.card.warn { border-left: 4px solid var(--accent); }
.need span + span::before { content: '・'; }
.others { font-size: 13px; }
.others summary { cursor: pointer; color: var(--accent-ink); }
.others ul { margin: 6px 0 0; padding-left: 1.2em; columns: 2; }

.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  display: inline-flex; align-items: center; gap: 4px; min-height: 36px; padding: 0 6px 0 12px; border-radius: 999px;
  border: 1px solid var(--btn2-border); background: var(--btn2-bg); color: var(--btn2-text); font-size: 13px;
}
.chip a { color: inherit; text-decoration: none; }
.chip button { width: 28px; height: 28px; border: none; background: transparent; color: var(--text-sub); cursor: pointer; }
.chip.add, .chip.pick { padding: 0 12px; cursor: pointer; }
.monster-add { display: flex; flex-direction: column; gap: 8px; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 8px; }
</style>
