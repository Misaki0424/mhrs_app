<script setup lang="ts" generic="T extends string">
// 切り替え（新着／人気、自分の／みんなの など）。v-model で選んだ値
const model = defineModel<T>({ required: true })
defineProps<{ options: { value: T; label: string }[]; label: string }>()
</script>

<template>
  <div class="ui-seg" role="group" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      :class="{ on: model === o.value }"
      :aria-pressed="model === o.value"
      @click="model = o.value"
    >{{ o.label }}</button>
  </div>
</template>

<style scoped>
.ui-seg { display: inline-flex; padding: 2px; border-radius: var(--radius-s); background: var(--surface-2); }
.ui-seg button {
  height: 32px; padding: 0 14px; white-space: nowrap; background: transparent; color: var(--text-sub); border: none;
  border-radius: 6px; font-size: 13px; cursor: pointer;
}
.ui-seg button:hover { color: var(--text); }
.ui-seg button.on { background: var(--sel-bg); color: var(--sel-text); box-shadow: var(--sel-shadow); font-weight: 700; }
</style>
