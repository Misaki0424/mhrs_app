<script setup lang="ts">
// モンスターのページ（対策タブ）：手持ちの武器で行くなら（効く属性の武器）
import { computed, shallowRef, watch } from 'vue'
import { SectionTitle } from '@/components/ui'
import { useAuthStore } from '@/stores/auth'
import { useHoldingsStore } from '@/stores/holdings'
import { loadWeapons } from '@/data/load'
import { ELEMENT_LABEL, WEAPON_TYPES, type ElementType, type Monster, type Weapon } from '@/data/types'
import { elementRanking } from '@/lib/monster'
import { weaponsForMonster } from '@/lib/gear'

const props = defineProps<{ monster: Monster }>()
const auth = useAuthStore()
const store = useHoldingsStore()
const weapons = shallowRef<Weapon[]>([])

watch(
  () => auth.session?.user.id,
  async (uid) => {
    if (!uid) return
    await store.load()
    if (store.weaponMarks.size && !weapons.value.length) weapons.value = await loadWeapons()
  },
  { immediate: true },
)
// 「ここまで持ってる」にした武器（強化前の武器は、もう強化して手元にないことが多いので入れない）
const marked = computed(() => weapons.value.filter((w) => store.weaponMarks.has(w.id)))
const picks = computed(() => weaponsForMonster(marked.value, elementRanking(props.monster)))
const typeLabel = (t: Weapon['type']) => WEAPON_TYPES.find((x) => x.key === t)?.label ?? t
</script>

<template>
  <section v-if="auth.signedIn && store.loaded" class="group">
    <SectionTitle><template #title>手持ちの武器で行くなら</template></SectionTitle>
    <p v-if="!store.weaponMarks.size" class="sub">
      <RouterLink to="/holdings?tab=weapons">手持ち › 武器</RouterLink>を入れると、効く属性の武器をここに出します。
    </p>
    <p v-else-if="weapons.length && !picks.length" class="sub">効く属性の武器は、手持ちにありません。</p>
    <ul v-else-if="picks.length" class="list">
      <li v-for="p in picks" :key="p.weapon.id + p.element" class="line">
        <span class="name">{{ p.weapon.name }}</span>
        <span class="detail">{{ typeLabel(p.weapon.type) }}・{{ ELEMENT_LABEL[p.element as ElementType] }}{{ p.val }}・{{ '★'.repeat(p.stars) }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.group { display: flex; flex-direction: column; gap: 8px; margin-top: var(--sp-item); }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list li + li { border-top: 1px solid var(--border-weak); }
.line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; min-height: 44px; padding: 6px 14px; color: var(--card-text); font-size: 14px; }
.name { flex: 1; min-width: 8em; }
.detail { font-size: 12px; color: var(--card-sub); }
</style>
