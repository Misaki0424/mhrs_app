<script setup lang="ts">
// お気に入りに入れる・外すボタン（ヘッダーの右上）
import { computed } from 'vue'
import { isFavorite, toggleFavorite, type Visited } from '@/lib/history'

const props = defineProps<{ item: Visited }>()
const on = computed(() => isFavorite(props.item))
</script>

<template>
  <button type="button" class="fav" :class="{ on }" :aria-pressed="on" :aria-label="on ? 'お気に入りから外す' : 'お気に入りに入れる'" @click="toggleFavorite(item)">
    <svg width="22" height="22" viewBox="0 0 24 24" :fill="on ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z" />
    </svg>
  </button>
</template>

<style scoped>
.fav { width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; border: none; border-radius: 50%; background: transparent; color: var(--text-sub); cursor: pointer; }
.fav:hover { background: var(--surface-2); }
.fav.on { color: var(--accent-ink); }
</style>
