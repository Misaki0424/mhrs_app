<script setup lang="ts">
// モンスターのページ（対策タブ）：このモンスター用に結んだ装備セット
import { computed, watch } from 'vue'
import { SectionTitle } from '@/components/ui'
import { useAuthStore } from '@/stores/auth'
import { useLoadoutsStore } from '@/stores/loadouts'

const props = defineProps<{ monsterId: string }>()
const auth = useAuthStore()
const store = useLoadoutsStore()

watch(
  () => auth.session?.user.id,
  (uid) => {
    if (uid) void store.load()
  },
  { immediate: true },
)
const sets = computed(() => store.list.filter((l) => l.monsterIds.includes(props.monsterId)))
</script>

<template>
  <section class="group">
    <SectionTitle><template #title>装備セット</template></SectionTitle>
    <p v-if="!auth.signedIn" class="sub">
      <RouterLink :to="{ name: 'login', query: { next: $route.fullPath } }">ログイン</RouterLink>すると、このモンスター用の装備セットを作れます。
    </p>
    <template v-else>
      <p v-if="store.loadError" class="sub" role="alert">{{ store.loadError }}</p>
      <ul v-else-if="sets.length" class="list">
        <li v-for="l in sets" :key="l.id">
          <RouterLink class="line" :to="{ name: 'build', query: { id: l.id } }">{{ l.name }}</RouterLink>
        </li>
      </ul>
      <RouterLink class="new" :to="{ name: 'build', query: { monster: monsterId } }">＋ このモンスター用にくむ</RouterLink>
    </template>
  </section>
</template>

<style scoped>
.group { display: flex; flex-direction: column; gap: 8px; margin-top: var(--sp-item); }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list li + li { border-top: 1px solid var(--border-weak); }
.line { display: flex; align-items: center; min-height: 44px; padding: 6px 14px; color: var(--card-text); font-size: 14px; text-decoration: none; }
.line:hover { background: var(--card-hi); }
.new { font-size: 14px; align-self: flex-start; padding: 6px 0; }
</style>
