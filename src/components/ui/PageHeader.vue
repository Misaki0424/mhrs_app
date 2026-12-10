<script setup lang="ts">
// 画面の上の帯：高さ56px（スマホ52px）・左右 --gutter・下に線。題名は太字。
// back を付けると「戻る」ボタン、help を付けると右端に「？」。右側に置くものは default スロットへ
import HelpButton from './HelpButton.vue'
const props = withDefaults(defineProps<{ title: string; back?: boolean; help?: boolean }>(), { back: false, help: false })
const emit = defineEmits<{ back: []; help: [] }>()
</script>

<template>
  <header class="ui-head" :class="{ 'has-back': props.back }">
    <button v-if="props.back" type="button" class="back" aria-label="戻る" @click="emit('back')">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
    </button>
    <h1 class="ui-title">{{ props.title }}</h1>
    <slot name="after-title" />
    <div class="grow"></div>
    <slot />
    <HelpButton v-if="props.help" @click="emit('help')" />
  </header>
</template>

<style scoped>
.ui-head {
  height: 56px; flex-shrink: 0; padding: 0 var(--gutter); display: flex; align-items: center; gap: 12px;
  border-bottom: 1px solid var(--border);
}
.ui-head.has-back { padding-left: calc(var(--gutter) - 14px); gap: 4px; }
.ui-title { margin: 0; font-size: 20px; }
.grow { flex: 1; }
.back {
  width: 44px; height: 44px; flex-shrink: 0; display: flex; align-items: center; justify-content: center;
  background: transparent; color: var(--text); border: none; border-radius: 50%; cursor: pointer;
}
.back:hover { background: var(--surface-2); }
@media (max-width: 760px) {
  .ui-head { height: 52px; gap: 8px; }
  .ui-title { font-size: 18px; }
}
</style>
