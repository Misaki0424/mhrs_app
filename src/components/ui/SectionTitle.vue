<script setup lang="ts">
// 区切りの見出し：見出し用の字体・本文の色。右側（「すべて見る」など）は default スロットへ
withDefaults(defineProps<{ tag?: 'h2' | 'h3' }>(), { tag: 'h2' })
</script>

<template>
  <div class="ui-section">
    <component :is="tag" class="section-title"><slot name="title" /></component>
    <slot />
  </div>
</template>

<style scoped>
.ui-section { min-height: 24px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
</style>
