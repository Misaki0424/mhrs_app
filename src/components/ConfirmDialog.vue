<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{ title: string; text?: string; confirmLabel?: string; danger?: boolean }>(),
  { text: '', confirmLabel: 'OK', danger: true },
)
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const cancelBtn = ref<HTMLButtonElement | null>(null)

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('cancel')
}
onMounted(async () => {
  document.addEventListener('keydown', onKey)
  await nextTick()
  cancelBtn.value?.focus()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" @click="emit('cancel')"></div>
    <div class="dialog" role="alertdialog" aria-modal="true" :aria-label="props.title">
      <div class="title">{{ props.title }}</div>
      <div v-if="props.text" class="text">{{ props.text }}</div>
      <div class="actions">
        <button ref="cancelBtn" type="button" class="b cancel" @click="emit('cancel')">キャンセル</button>
        <button type="button" class="b ok" :class="{ danger: props.danger }" @click="emit('confirm')">{{ props.confirmLabel }}</button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; z-index: 40; background: rgba(12, 9, 6, 0.82); }
.dialog {
  position: fixed; z-index: 41; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: 340px; max-width: calc(100vw - 32px); padding: 16px 24px;
  border-radius: var(--radius-l); background: var(--surface); border: 1px solid var(--border-strong);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.6);
  display: flex; flex-direction: column; gap: 12px;
}
.title { font-size: 16px; font-weight: 700; }
.text { font-size: 13px; line-height: 1.7; color: var(--text-2); }
.actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
.b { height: 40px; padding: 0 16px; border-radius: var(--radius-s); font-size: 13px; cursor: pointer; }
.cancel { background: transparent; color: var(--text); border: 1px solid var(--border-strong); }
.ok { background: var(--accent); color: var(--on-accent); border: none; font-weight: 700; }
.ok.danger { background: var(--danger); }
</style>
