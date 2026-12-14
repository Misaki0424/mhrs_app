<script setup lang="ts">
// モンスターのメモ：よく使う項目はボタンで付け、ほかは自由に書く（ログインが必要）
import { ref, watch } from 'vue'
import { UiButton } from '@/components/ui'
import { useAuthStore } from '@/stores/auth'
import { fetchNote, saveNote } from '@/lib/holdings-repo'

const props = defineProps<{ monsterId: string }>()
const auth = useAuthStore()

const TAGS = [
  '閃光が効く', '閃光が効かない', '落とし穴が効く', 'シビレ罠が効く', '罠が効かない',
  '耳栓ほしい', '風圧耐性ほしい', '振動対策ほしい', '属性やられ耐性ほしい', '状態異常の対策がいる',
  '苦手', '得意',
]

const tags = ref<string[]>([])
const memo = ref('')
const state = ref<'loading' | 'ready' | 'saving' | 'saved' | 'error'>('loading')
const error = ref('')

watch(
  () => [props.monsterId, auth.session?.user.id] as const,
  async ([id, uid]) => {
    if (!uid) return
    state.value = 'loading'
    error.value = ''
    try {
      const n = await fetchNote(id)
      tags.value = n?.tags ?? []
      memo.value = n?.memo ?? ''
      state.value = 'ready'
    } catch (e) {
      error.value = e instanceof Error ? e.message : '読み込めませんでした'
      state.value = 'error'
    }
  },
  { immediate: true },
)

function toggle(t: string) {
  tags.value = tags.value.includes(t) ? tags.value.filter((x) => x !== t) : [...tags.value, t]
  if (state.value === 'saved') state.value = 'ready'
}
async function save() {
  const uid = auth.session?.user.id
  if (!uid) return
  state.value = 'saving'
  error.value = ''
  try {
    await saveNote(uid, props.monsterId, { tags: tags.value, memo: memo.value })
    state.value = 'saved'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存できませんでした'
    state.value = 'error'
  }
}
</script>

<template>
  <div v-if="!auth.signedIn" class="note">
    <p class="sub">メモはログインすると書けます（どの端末からでも同じメモが見られます）。</p>
    <RouterLink :to="{ name: 'login', query: { next: $route.fullPath } }">ログインする</RouterLink>
  </div>
  <p v-else-if="state === 'loading'" class="sub" role="status">読み込み中…</p>
  <form v-else class="note" @submit.prevent="save">
    <div class="tags" role="group" aria-label="よく使うメモ">
      <button v-for="t in TAGS" :key="t" type="button" class="tag" :class="{ on: tags.includes(t) }" :aria-pressed="tags.includes(t)" @click="toggle(t)">
        {{ t }}
      </button>
    </div>
    <textarea
      v-model="memo"
      class="input memo"
      rows="5"
      maxlength="2000"
      placeholder="動きのクセ・持っていく物など"
      aria-label="メモ"
      @input="state === 'saved' && (state = 'ready')"
    />
    <div class="actions">
      <UiButton variant="primary" type="submit" :disabled="state === 'saving'">保存</UiButton>
      <span v-if="state === 'saved'" class="ok" role="status">保存しました</span>
      <span v-if="error" class="err" role="alert">{{ error }}</span>
    </div>
  </form>
</template>

<style scoped>
.note { display: flex; flex-direction: column; gap: var(--sp-item); align-items: flex-start; }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.tags { display: flex; flex-wrap: wrap; gap: 6px; }
.tag {
  min-height: 36px; padding: 0 12px; border-radius: var(--radius-s); border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 13px; cursor: pointer;
}
.tag.on { background: var(--accent-soft); border-color: var(--accent-edge); color: var(--accent-ink); font-weight: 700; }
.memo { height: auto; padding: 12px 14px; line-height: 1.7; resize: vertical; }
.actions { display: flex; align-items: center; gap: 12px; }
.ok { font-size: 13px; color: var(--success); }
.err { font-size: 13px; color: var(--danger-text); }
</style>
