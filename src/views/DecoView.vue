<script setup lang="ts">
// 珠のページ：スキル・スロット・素材。ログインしていれば持っている数と「欲しい」
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { PageHeader, SectionTitle, UiBadge } from '@/components/ui'
import FavoriteButton from '@/components/FavoriteButton.vue'
import MaterialList from '@/components/detail/MaterialList.vue'
import WishButton from '@/components/gear/WishButton.vue'
import { loadDecorations, loadSkills } from '@/data/load'
import type { Decoration, Skill } from '@/data/types'
import { addRecent } from '@/lib/history'
import { useBack } from '@/lib/back'
import { useAuthStore } from '@/stores/auth'
import { useHoldingsStore } from '@/stores/holdings'

const route = useRoute()
const back = useBack()
const auth = useAuthStore()
const holdings = useHoldingsStore()
const deco = shallowRef<Decoration | null>(null)
const skill = shallowRef<Skill | null>(null)
const notFound = ref(false)

watch(
  () => route.params.id,
  async (id) => {
    const [decos, skills] = await Promise.all([loadDecorations(), loadSkills()])
    const d = decos.find((x) => x.id === id) ?? null
    deco.value = d
    notFound.value = !d
    if (!d) return
    skill.value = skills.find((s) => s.id === d.skillId) ?? null
    addRecent({ kind: 'deco', id: d.id, name: d.name })
  },
  { immediate: true },
)
watch(
  () => auth.session?.user.id,
  (uid) => uid && void holdings.load(),
  { immediate: true },
)
const count = computed(() => (deco.value ? holdings.decos.get(deco.value.id) ?? 0 : 0))
</script>

<template>
  <PageHeader :title="deco?.name ?? '珠'" back @back="back">
    <template #after-title><UiBadge v-if="deco" variant="neutral">レア{{ deco.rare }}</UiBadge></template>
    <WishButton v-if="deco && auth.signedIn && holdings.loaded" kind="deco" :target-id="deco.id" :name="deco.name" />
    <FavoriteButton v-if="deco" :item="{ kind: 'deco', id: deco.id, name: deco.name }" />
  </PageHeader>
  <main class="dp-body">
    <p v-if="notFound" class="dp-sub">この珠は見つかりませんでした。</p>
    <p v-else-if="!deco" class="dp-sub" role="status">読み込み中…</p>
    <template v-else>
      <div class="dp-card">
        <dl class="dp-stats">
          <div><dt>スキル</dt><dd><RouterLink v-if="skill" :to="`/skill/${skill.id}`">{{ skill.name }}</RouterLink></dd></div>
          <div><dt>1つで</dt><dd>Lv{{ deco.skillLv }}</dd></div>
          <div><dt>スロット</dt><dd>Lv{{ deco.slotLv }}</dd></div>
          <div v-if="auth.signedIn && holdings.loaded"><dt>持っている数</dt><dd>{{ count }}</dd></div>
        </dl>
        <p v-if="skill" class="dp-sub">{{ skill.explain }}</p>
      </div>
      <p v-if="auth.signedIn" class="dp-sub"><RouterLink to="/holdings?tab=decos">手持ち › 珠</RouterLink>で数を変えられます。</p>

      <section class="dp-group">
        <SectionTitle><template #title>作るのに使う素材</template></SectionTitle>
        <MaterialList :materials="deco.materials" />
      </section>
    </template>
  </main>
</template>
