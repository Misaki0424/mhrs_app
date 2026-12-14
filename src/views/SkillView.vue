<script setup lang="ts">
// スキルのページ：Lv ごとの効果／珠／付く防具／護石の錬金で出るか
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { PageHeader, SectionTitle, UiBadge, UiButton } from '@/components/ui'
import FavoriteButton from '@/components/FavoriteButton.vue'
import { loadAlchemy, loadArmor, loadDecorations, loadSkills } from '@/data/load'
import { ALCHEMY_LABEL, ARMOR_PART_LABEL, RANK_LABEL, type ArmorSeries, type Decoration, type Rank, type Skill, type SkillAlchemy } from '@/data/types'
import { charmMaxLevel } from '@/lib/charm-skills'
import { addRecent } from '@/lib/history'
import { useBack } from '@/lib/back'

const route = useRoute()
const back = useBack()
const skill = shallowRef<Skill | null>(null)
const decos = shallowRef<Decoration[]>([])
const armor = shallowRef<ArmorSeries[]>([])
const alchemy = shallowRef<SkillAlchemy | null>(null)
const notFound = ref(false)
const showAll = ref(false)

watch(
  () => route.params.id,
  async (id) => {
    const [skills, d, a, al] = await Promise.all([loadSkills(), loadDecorations(), loadArmor(), loadAlchemy()])
    const s = skills.find((x) => x.id === id) ?? null
    skill.value = s
    notFound.value = !s
    if (!s) return
    addRecent({ kind: 'skill', id: s.id, name: s.name })
    decos.value = d.filter((x) => x.skillId === s.id).sort((x, y) => x.slotLv - y.slotLv)
    armor.value = a
    alchemy.value = al.find((x) => x.skillId === s.id) ?? null
    showAll.value = false
  },
  { immediate: true },
)

const RANK_ORDER: Rank[] = ['master', 'high', 'low']
/** このスキルが付く防具（シリーズごと。マスター → 上位 → 下位、レアの高い順） */
const pieces = computed(() => {
  const s = skill.value
  if (!s) return []
  return armor.value
    .map((series) => ({
      series,
      list: series.pieces
        .map((p) => ({ p, lv: p.skills.find((k) => k.skillId === s.id)?.lv ?? 0 }))
        .filter((x) => x.lv > 0),
    }))
    .filter((x) => x.list.length)
    .sort(
      (a, b) =>
        RANK_ORDER.indexOf(a.series.rank) - RANK_ORDER.indexOf(b.series.rank) ||
        Math.max(...b.series.pieces.map((p) => p.rare)) - Math.max(...a.series.pieces.map((p) => p.rare)),
    )
})
const shownPieces = computed(() => (showAll.value ? pieces.value : pieces.value.slice(0, 20)))

/** 護石の錬金：どの錬金で、最大 Lv いくつまで出るか */
const charm = computed(() => {
  const a = alchemy.value
  if (!a) return null
  const max = Math.min(charmMaxLevel(a), skill.value?.maxLevel ?? 7)
  const byPattern = a.patterns
    .map((p) => {
      let lv = 0
      ;[p.skill1, p.skill2].forEach((rates) => rates.forEach((r, i) => r > 0 && (lv = Math.max(lv, i + 1))))
      return { label: ALCHEMY_LABEL[p.pattern] ?? p.pattern, lv: Math.min(lv, skill.value?.maxLevel ?? 7) }
    })
    .filter((x) => x.lv > 0)
  return { max, byPattern }
})
</script>

<template>
  <PageHeader :title="skill?.name ?? 'スキル'" back @back="back">
    <template #after-title><UiBadge v-if="skill" variant="neutral">最大 Lv{{ skill.maxLevel }}</UiBadge></template>
    <FavoriteButton v-if="skill" :item="{ kind: 'skill', id: skill.id, name: skill.name }" />
  </PageHeader>
  <main class="dp-body">
    <p v-if="notFound" class="dp-sub">このスキルは見つかりませんでした。</p>
    <p v-else-if="!skill" class="dp-sub" role="status">読み込み中…</p>
    <template v-else>
      <p class="dp-text">{{ skill.explain }}</p>

      <section class="dp-group">
        <SectionTitle><template #title>Lv ごとの効果</template></SectionTitle>
        <ul class="dp-list">
          <li v-for="(t, i) in skill.levels" :key="i" class="dp-line">
            <b class="lv">Lv{{ i + 1 }}</b>
            <span class="dp-name">{{ t }}</span>
          </li>
        </ul>
      </section>

      <section class="dp-group">
        <SectionTitle><template #title>珠</template></SectionTitle>
        <p v-if="!decos.length" class="dp-sub">このスキルの珠はありません。</p>
        <ul v-else class="dp-list">
          <li v-for="d in decos" :key="d.id">
            <RouterLink :to="`/deco/${d.id}`" class="dp-line">
              <span class="dp-name">{{ d.name }}</span>
              <span class="dp-detail">スロット Lv{{ d.slotLv }}・1つで Lv{{ d.skillLv }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section class="dp-group">
        <SectionTitle><template #title>護石</template></SectionTitle>
        <p v-if="!charm" class="dp-sub">護石の錬金では出ません。</p>
        <template v-else>
          <p class="dp-sub">錬金で最大 Lv{{ charm.max }} まで出ます。</p>
          <div class="dp-chips">
            <span v-for="p in charm.byPattern" :key="p.label" class="dp-chip">{{ p.label }} <b>Lv{{ p.lv }}</b></span>
          </div>
        </template>
      </section>

      <section class="dp-group">
        <SectionTitle>
          <template #title>付いている防具（{{ pieces.length }}シリーズ）</template>
          <UiButton v-if="pieces.length > 20" variant="ghost" size="sm" @click="showAll = !showAll">{{ showAll ? 'たたむ' : '全部見る' }}</UiButton>
        </SectionTitle>
        <p v-if="!pieces.length" class="dp-sub">このスキルが付く防具はありません。</p>
        <ul v-else class="dp-list">
          <li v-for="x in shownPieces" :key="x.series.id">
            <RouterLink :to="`/armor/${x.series.id}`" class="dp-line">
              <span class="dp-name">{{ x.series.name }} <span class="dp-detail">{{ RANK_LABEL[x.series.rank] }}</span></span>
              <span class="dp-detail">{{ x.list.map((i) => `${ARMOR_PART_LABEL[i.p.part]}${i.lv}`).join('・') }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>
    </template>
  </main>
</template>

<style scoped>
.lv { flex: none; width: 3em; font-size: 13px; }
</style>
