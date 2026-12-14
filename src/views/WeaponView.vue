<script setup lang="ts">
// 武器のページ：性能・切れ味・百竜スキル・素材・強化の流れ。ログインしていれば「ここまで持ってる」と「欲しい」
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { PageHeader, SectionTitle, UiBadge } from '@/components/ui'
import FavoriteButton from '@/components/FavoriteButton.vue'
import MaterialList from '@/components/detail/MaterialList.vue'
import WishButton from '@/components/gear/WishButton.vue'
import { loadRampageSkills, loadWeapons } from '@/data/load'
import { ELEMENT_LABEL, WEAPON_TYPES, type RampageSkill, type Weapon } from '@/data/types'
import { ownedWeaponIds } from '@/lib/gear'
import { slotLabel } from '@/lib/charm'
import { addRecent } from '@/lib/history'
import { useBack } from '@/lib/back'
import { useAuthStore } from '@/stores/auth'
import { useHoldingsStore } from '@/stores/holdings'

const route = useRoute()
const back = useBack()
const auth = useAuthStore()
const holdings = useHoldingsStore()
const weapon = shallowRef<Weapon | null>(null)
const byId = shallowRef(new Map<string, Weapon>())
const rampage = shallowRef(new Map<string, RampageSkill>())
const notFound = ref(false)

watch(
  () => route.params.id,
  async (id) => {
    const [ws, rs] = await Promise.all([loadWeapons(), loadRampageSkills()])
    byId.value = new Map(ws.map((w) => [w.id, w]))
    rampage.value = new Map(rs.map((r) => [r.id, r]))
    const w = byId.value.get(String(id)) ?? null
    weapon.value = w
    notFound.value = !w
    if (w) addRecent({ kind: 'weapon', id: w.id, name: w.name })
  },
  { immediate: true },
)
watch(
  () => auth.session?.user.id,
  (uid) => uid && void holdings.load(),
  { immediate: true },
)
const mine = computed(() => auth.signedIn && holdings.loaded)

const typeLabel = computed(() => WEAPON_TYPES.find((t) => t.key === weapon.value?.type)?.label ?? '')
const from = computed(() => (weapon.value?.upgradeFrom ? byId.value.get(weapon.value.upgradeFrom) ?? null : null))
const next = computed(() => [...byId.value.values()].filter((w) => w.upgradeFrom === weapon.value?.id))
const owned = computed(() => ownedWeaponIds(holdings.weaponMarks, byId.value))
const state = computed(() => {
  const id = weapon.value?.id ?? ''
  return holdings.weaponMarks.has(id) ? 'mark' : owned.value.has(id) ? 'implied' : 'none'
})

const SHARP = [
  { label: '赤', color: '#d64545' },
  { label: '橙', color: '#e8833a' },
  { label: '黄', color: '#e6c33b' },
  { label: '緑', color: '#5fae4a' },
  { label: '青', color: '#3f7fd6' },
  { label: '白', color: '#f2f2f2' },
  { label: '紫', color: '#a35bd6' },
]
/** 切れ味の一番長いもの（匠を入れて）。棒の長さをこれにそろえる */
const SHARP_MAX = 400
const sharpTotal = computed(() => (weapon.value?.sharpness ?? []).reduce((a, b) => a + b, 0))
const handicraft = computed(() => (weapon.value?.handicraft ?? []).reduce((a, b) => a + b, 0))
</script>

<template>
  <PageHeader :title="weapon?.name ?? '武器'" back @back="back">
    <template #after-title><UiBadge v-if="weapon" variant="neutral">{{ typeLabel }}</UiBadge></template>
    <WishButton v-if="weapon && mine" kind="weapon" :target-id="weapon.id" :name="weapon.name" />
    <FavoriteButton v-if="weapon" :item="{ kind: 'weapon', id: weapon.id, name: weapon.name }" />
  </PageHeader>
  <main class="dp-body">
    <p v-if="notFound" class="dp-sub">この武器は見つかりませんでした。</p>
    <p v-else-if="!weapon" class="dp-sub" role="status">読み込み中…</p>
    <template v-else>
      <div class="dp-card">
        <dl class="dp-stats">
          <div><dt>攻撃</dt><dd>{{ weapon.atk }}</dd></div>
          <div><dt>会心率</dt><dd>{{ weapon.crit }}%</dd></div>
          <div v-for="e in weapon.elements" :key="e.type"><dt>{{ ELEMENT_LABEL[e.type] }}</dt><dd>{{ e.val }}</dd></div>
          <div v-if="weapon.def"><dt>防御</dt><dd>+{{ weapon.def }}</dd></div>
          <div><dt>スロット</dt><dd>{{ slotLabel(weapon.slots) }}</dd></div>
          <div v-if="weapon.rampageSlots.length"><dt>百竜スロット</dt><dd>{{ weapon.rampageSlots.join('-') }}</dd></div>
          <div><dt>レア</dt><dd>{{ weapon.rare }}</dd></div>
        </dl>
        <div v-if="weapon.sharpness && sharpTotal" class="sharp-wrap">
          <span class="dp-detail">切れ味<template v-if="handicraft">（匠で最大 +{{ handicraft }}）</template></span>
          <div class="sharp" role="img" :aria-label="SHARP.map((c, i) => (weapon!.sharpness![i] ? `${c.label}${weapon!.sharpness![i]}` : '')).filter(Boolean).join('・')">
            <span v-for="(c, i) in SHARP" :key="c.label" :style="{ flexGrow: weapon.sharpness[i] ?? 0, background: c.color }"></span>
            <span v-if="handicraft" class="hc" :style="{ flexGrow: handicraft }"></span>
            <span :style="{ flexGrow: Math.max(0, SHARP_MAX - sharpTotal - handicraft) }"></span>
          </div>
        </div>
      </div>

      <div v-if="mine" class="dp-actions">
        <button type="button" class="own-btn" :class="state" :aria-pressed="state === 'mark'" @click="holdings.toggleWeapon(weapon.id)">
          {{ state === 'mark' ? '✓ ここまで持ってる' : state === 'implied' ? '持ってる（この先まで強化済み）' : 'ここまで持ってる' }}
        </button>
      </div>
      <p v-if="holdings.actionError" class="dp-sub err" role="alert">{{ holdings.actionError }}</p>

      <section v-if="weapon.rampageSkillIds.length" class="dp-group">
        <SectionTitle><template #title>選べる百竜スキル</template></SectionTitle>
        <ul class="dp-list">
          <li v-for="id in weapon.rampageSkillIds" :key="id" class="dp-line">
            <span class="dp-name">{{ rampage.get(id)?.name ?? id }}</span>
            <span class="dp-detail">{{ rampage.get(id)?.explain }}</span>
          </li>
        </ul>
      </section>

      <section class="dp-group">
        <SectionTitle><template #title>強化の流れ</template></SectionTitle>
        <ul class="dp-list">
          <li v-if="from">
            <RouterLink :to="`/weapon/${from.id}`" class="dp-line"><span class="dp-detail">強化元</span><span class="dp-name">{{ from.name }}</span></RouterLink>
          </li>
          <li v-for="n in next" :key="n.id">
            <RouterLink :to="`/weapon/${n.id}`" class="dp-line"><span class="dp-detail">強化先</span><span class="dp-name">{{ n.name }}</span></RouterLink>
          </li>
          <li v-if="!from && !next.length" class="dp-line"><span class="dp-detail">強化元・強化先はありません</span></li>
        </ul>
      </section>

      <section v-if="weapon.craft.length" class="dp-group">
        <SectionTitle><template #title>生産の素材</template></SectionTitle>
        <MaterialList :materials="weapon.craft" />
      </section>
      <section v-if="weapon.upgradeFrom" class="dp-group">
        <SectionTitle><template #title>強化の素材</template></SectionTitle>
        <MaterialList :materials="weapon.upgrade" />
      </section>
    </template>
  </main>
</template>

<style scoped>
.sharp-wrap { display: flex; flex-direction: column; gap: 4px; }
.sharp { display: flex; height: 14px; border-radius: 3px; overflow: hidden; border: 1px solid var(--border-weak); background: var(--surface-2); }
.sharp span { flex-basis: 0; }
.sharp .hc { background: repeating-linear-gradient(45deg, var(--border-weak) 0 3px, transparent 3px 6px); }
.own-btn {
  min-height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 13px; cursor: pointer;
}
.own-btn.mark { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 700; }
.own-btn.implied { border-color: var(--success); color: var(--success); }
.err { color: var(--danger-text); }
</style>
