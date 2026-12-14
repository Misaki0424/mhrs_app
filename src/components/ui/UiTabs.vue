<script setup lang="ts" generic="T extends string">
// 下線のタブ（武器ごと・部位ごと など）。count を付けると横に小さく数を出す
const model = defineModel<T>({ required: true })
defineProps<{ options: { value: T; label: string; count?: number }[]; label: string }>()
</script>

<template>
  <div class="ui-tabs" role="tablist" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      role="tab"
      :class="{ on: model === o.value }"
      :aria-selected="model === o.value"
      @click="model = o.value"
    >{{ o.label }}<span v-if="o.count !== undefined" class="n">{{ o.count }}</span></button>
  </div>
</template>

<style scoped>
/* 入りきらない時は横に送れる（文字は折り返さない） */
.ui-tabs { height: 44px; flex-shrink: 0; display: flex; align-items: flex-end; gap: 4px; border-bottom: 1px solid var(--border); overflow-x: auto; scrollbar-width: none; }
.ui-tabs::-webkit-scrollbar { display: none; }
.ui-tabs button {
  height: 40px; padding: 0 12px; flex-shrink: 0; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px; background: transparent;
  color: var(--text-sub); border: none; border-bottom: 2px solid transparent; font-size: 13px; cursor: pointer;
}
.ui-tabs button:hover { color: var(--text); }
.ui-tabs button.on { color: var(--text); border-bottom-color: var(--accent); font-weight: 700; }
.n { font-size: 11px; font-weight: 400; color: var(--text-faint); }
</style>
