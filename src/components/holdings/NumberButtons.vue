<script setup lang="ts">
// 数字を1回押して選ぶ（Lv・スロット）。labels を渡すと 0 を「ー」などで表示
const model = defineModel<number | null>({ required: true })
defineProps<{ values: number[]; label: string; labels?: Record<number, string> }>()
</script>

<template>
  <div class="nums" role="group" :aria-label="label">
    <button
      v-for="v in values"
      :key="v"
      type="button"
      :class="{ on: model === v }"
      :aria-pressed="model === v"
      @click="model = v"
    >{{ labels?.[v] ?? v }}</button>
  </div>
</template>

<style scoped>
.nums { display: inline-flex; flex-wrap: wrap; gap: 6px; }
.nums button {
  min-width: 44px; height: 40px; padding: 0 10px; border-radius: var(--radius-s); border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 15px; font-weight: 700; cursor: pointer;
}
.nums button.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
</style>
