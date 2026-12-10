<script setup lang="ts">
// ボタン：primary（金・いちばん大事な操作。1画面に1つが目安）／secondary（枠・ふつう）／ghost（文字だけ・控えめ）／danger（削除・通報）
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    size?: 'sm' | 'md' | 'lg'
    type?: 'button' | 'submit'
    disabled?: boolean
    block?: boolean
  }>(),
  { variant: 'secondary', size: 'md', type: 'button', disabled: false, block: false },
)
</script>

<template>
  <button :type="type" class="ui-btn" :class="[variant, size, { block }]" :disabled="disabled">
    <slot name="icon" />
    <slot />
  </button>
</template>

<style scoped>
.ui-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap;
  border-radius: var(--radius-s); font-weight: 700; cursor: pointer; border: 1px solid transparent;
  transition: background 0.12s, border-color 0.12s, color 0.12s, transform 0.08s;
}
.ui-btn:active:not(:disabled) { transform: translateY(1px); }
.ui-btn:disabled { opacity: 0.45; cursor: default; }
.ui-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.block { width: 100%; }
/* 大きさ */
.sm { height: 30px; padding: 0 12px; font-size: 12px; }
.md { height: 38px; padding: 0 16px; font-size: 13px; }
.lg { height: 44px; padding: 0 22px; font-size: 14px; }
/* 種類 */
.primary { background: var(--accent); color: var(--on-accent); }
.primary:hover:not(:disabled) { background: var(--accent-hover); }
.secondary { background: transparent; color: var(--text); border-color: var(--border-strong); font-weight: 500; }
.secondary:hover:not(:disabled) { border-color: var(--line-hover); }
.ghost { background: transparent; color: var(--text-sub); font-weight: 500; }
.ghost:hover:not(:disabled) { color: var(--text); background: var(--surface-2); }
.danger { background: var(--danger); color: var(--on-accent); }
.danger:hover:not(:disabled) { filter: brightness(1.08); }
</style>
