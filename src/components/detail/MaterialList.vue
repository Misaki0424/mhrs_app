<script setup lang="ts">
// 素材の一覧（アイテムは素材のページへ。「骨MR素材 30pt」のような種類の指定はそのまま）
import { onMounted, shallowRef } from 'vue'
import { loadItems } from '@/data/load'
import type { Material } from '@/data/types'

defineProps<{ materials: Material[] }>()
const names = shallowRef(new Map<string, string>())
onMounted(async () => {
  names.value = new Map((await loadItems()).map((i) => [i.id, i.name]))
})
</script>

<template>
  <p v-if="!materials.length" class="dp-sub">素材のデータがありません（イベント・特典など）。</p>
  <ul v-else class="dp-list">
    <li v-for="(m, i) in materials" :key="i">
      <RouterLink v-if="m.itemId" :to="`/item/${m.itemId}`" class="dp-line">
        <span class="dp-name">{{ names.get(m.itemId) ?? m.itemId }}</span>
        <span class="dp-num">×{{ m.num }}</span>
      </RouterLink>
      <span v-else class="dp-line">
        <span class="dp-name">{{ m.category }}<span class="dp-detail">（どれでも）</span></span>
        <span class="dp-num">{{ m.num }}pt</span>
      </span>
    </li>
  </ul>
</template>
