<script setup lang="ts">
// 「欲しい」に入れる・外すボタン（しおりの形）
import { computed } from 'vue'
import { useHoldingsStore } from '@/stores/holdings'
import type { WishKind } from '@/lib/gear'

const props = defineProps<{ kind: WishKind; targetId: string; name: string }>()
const store = useHoldingsStore()
const on = computed(() => !!store.wishOf(props.kind, props.targetId))
</script>

<template>
  <button
    type="button"
    class="wish"
    :class="{ on }"
    :aria-pressed="on"
    :aria-label="on ? `${name}を欲しいものから外す` : `${name}を欲しいものに入れる`"
    :title="on ? '欲しいものから外す' : '欲しいものに入れる'"
    @click.stop="store.toggleWish(kind, targetId)"
  >
    <svg width="20" height="20" viewBox="0 0 24 24" :fill="on ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 3.5h12v17l-6-4-6 4z" />
    </svg>
  </button>
</template>

<style scoped>
.wish { flex: none; width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; border: none; border-radius: 50%; background: transparent; color: var(--text-sub); cursor: pointer; }
.wish:hover { background: var(--card-hi); }
.wish.on { color: var(--accent-ink); }
</style>
