<script setup lang="ts">
// 防具のページ（シリーズ）：部位ごとの性能・スロット・スキル・素材。ログインしていれば「持ってる」と「欲しい」
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { PageHeader, SectionTitle, UiBadge } from '@/components/ui'
import FavoriteButton from '@/components/FavoriteButton.vue'
import MaterialList from '@/components/detail/MaterialList.vue'
import WishButton from '@/components/gear/WishButton.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { loadArmor, loadSkills } from '@/data/load'
import { ARMOR_PART_LABEL, RANK_LABEL, type ArmorSeries } from '@/data/types'
import { applyAugment, isEmptyAugment } from '@/lib/gear'
import { slotLabel } from '@/lib/charm'
import { addRecent } from '@/lib/history'
import { useBack } from '@/lib/back'
import { useAuthStore } from '@/stores/auth'
import { useHoldingsStore } from '@/stores/holdings'

const route = useRoute()
const back = useBack()
const auth = useAuthStore()
const holdings = useHoldingsStore()
const series = shallowRef<ArmorSeries | null>(null)
const skillName = shallowRef(new Map<string, string>())
const notFound = ref(false)

watch(
  () => route.params.id,
  async (id) => {
    const [armor, skills] = await Promise.all([loadArmor(), loadSkills()])
    const s = armor.find((x) => String(x.id) === id) ?? null
    series.value = s
    notFound.value = !s
    skillName.value = new Map(skills.map((x) => [x.id, x.name]))
    if (s) addRecent({ kind: 'armor', id: String(s.id), name: s.name })
  },
  { immediate: true },
)
watch(
  () => auth.session?.user.id,
  (uid) => uid && void holdings.load(),
  { immediate: true },
)
const mine = computed(() => auth.signedIn && holdings.loaded)

const RES = ['火', '水', '氷', '雷', '龍']
/** シリーズ全部を着た時のスキル */
const total = computed(() => {
  const m = new Map<string, number>()
  for (const p of series.value?.pieces ?? []) for (const s of p.skills) m.set(s.skillId, (m.get(s.skillId) ?? 0) + s.lv)
  return [...m].sort((a, b) => b[1] - a[1])
})
const allOwned = computed(() => !!series.value?.pieces.every((p) => holdings.armor.has(p.id)))
function toggleAll() {
  const s = series.value
  if (s) setOwned(s.pieces.map((p) => p.id), !allOwned.value)
}
// 外すと傀異錬成の記録も消えるので、錬成がある時はたずねる
const askRemove = ref<string[] | null>(null)
function setOwned(ids: string[], on: boolean) {
  if (!on && ids.some((id) => !isEmptyAugment(holdings.armor.get(id)))) askRemove.value = ids
  else void holdings.setArmorOwned(ids, on)
}
function confirmRemove() {
  const ids = askRemove.value
  askRemove.value = null
  if (ids) void holdings.setArmorOwned(ids, false)
}
</script>

<template>
  <PageHeader :title="series?.name ?? '防具'" back @back="back">
    <template #after-title><UiBadge v-if="series" variant="neutral">{{ RANK_LABEL[series.rank] }}</UiBadge></template>
    <FavoriteButton v-if="series" :item="{ kind: 'armor', id: String(series.id), name: series.name }" />
  </PageHeader>
  <main class="dp-body">
    <p v-if="notFound" class="dp-sub">この防具は見つかりませんでした。</p>
    <p v-else-if="!series" class="dp-sub" role="status">読み込み中…</p>
    <template v-else>
      <section class="dp-group">
        <SectionTitle><template #title>全部着たときのスキル</template></SectionTitle>
        <div class="dp-chips">
          <RouterLink v-for="[id, lv] in total" :key="id" :to="`/skill/${id}`" class="dp-chip">{{ skillName.get(id) ?? id }} <b>{{ lv }}</b></RouterLink>
        </div>
      </section>
      <div v-if="mine" class="dp-actions">
        <button type="button" class="all" :class="{ on: allOwned }" :aria-pressed="allOwned" @click="toggleAll">
          {{ allOwned ? '✓ 全部持ってる' : 'まとめて持ってる' }}
        </button>
        <span class="dp-sub">傀異錬成は<RouterLink to="/holdings?tab=armor">手持ち › 防具</RouterLink>で入れられます。</span>
      </div>
      <p v-if="holdings.actionError" class="dp-sub err" role="alert">{{ holdings.actionError }}</p>

      <section v-for="p in series.pieces" :key="p.id" class="dp-group">
        <SectionTitle>
          <template #title>{{ ARMOR_PART_LABEL[p.part] }}：{{ p.name }}</template>
          <span v-if="mine" class="own">
            <button type="button" class="mark" :class="{ on: holdings.armor.has(p.id) }" :aria-pressed="holdings.armor.has(p.id)" @click="setOwned([p.id], !holdings.armor.has(p.id))">
              {{ holdings.armor.has(p.id) ? '✓ 持ってる' : '持ってる' }}
            </button>
            <WishButton kind="armor" :target-id="p.id" :name="p.name" />
          </span>
        </SectionTitle>
        <div class="dp-card">
          <dl class="dp-stats">
            <div><dt>防御</dt><dd>{{ p.def }}</dd></div>
            <div><dt>スロット</dt><dd>{{ slotLabel(p.slots) }}</dd></div>
            <div><dt>レア</dt><dd>{{ p.rare }}</dd></div>
            <div><dt>耐性（{{ RES.join('・') }}）</dt><dd>{{ p.res.join(' / ') }}</dd></div>
          </dl>
          <div class="dp-chips">
            <RouterLink v-for="s in p.skills" :key="s.skillId" :to="`/skill/${s.skillId}`" class="dp-chip">{{ skillName.get(s.skillId) ?? s.skillId }} <b>{{ s.lv }}</b></RouterLink>
          </div>
          <p v-if="mine && !isEmptyAugment(holdings.armor.get(p.id))" class="dp-sub">
            傀異錬成のあと：スロット {{ slotLabel(applyAugment(p, holdings.armor.get(p.id)).slots) }}・{{
              applyAugment(p, holdings.armor.get(p.id)).skills.map((s) => `${skillName.get(s.skillId) ?? s.skillId}${s.lv}`).join('・')
            }}・防御{{ applyAugment(p, holdings.armor.get(p.id)).def }}
          </p>
          <details class="mats">
            <summary>素材</summary>
            <MaterialList :materials="p.materials" />
          </details>
        </div>
      </section>
    </template>
    <ConfirmDialog
      v-if="askRemove"
      title="「持ってる」を外しますか？"
      text="傀異錬成の記録も消えます。"
      confirm-label="外す"
      @confirm="confirmRemove"
      @cancel="askRemove = null"
    />
  </main>
</template>

<style scoped>
.own { display: inline-flex; align-items: center; gap: 4px; }
.mark, .all {
  min-height: 32px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 12px; cursor: pointer;
}
.mark.on, .all.on { border-color: var(--success); color: var(--success); font-weight: 700; }
.mats summary { cursor: pointer; color: var(--accent-ink); font-size: 13px; }
.mats[open] summary { margin-bottom: 8px; }
.err { color: var(--danger-text); }
</style>
