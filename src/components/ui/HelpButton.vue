<script setup lang="ts">
// 「？」ボタン：押すと、この画面の使い方を出す
const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <button type="button" class="ui-help" aria-label="この画面の使い方" @click="emit('click')">?</button>
</template>

<style scoped>
.ui-help {
  width: 36px; height: 36px; flex-shrink: 0; background: var(--btn2-bg); color: var(--btn2-text);
  border: 1px solid var(--btn2-border); border-radius: 50%; font-size: 15px; font-weight: 800; cursor: pointer;
}
.ui-help:hover { background: var(--btn2-hover); }
</style>
