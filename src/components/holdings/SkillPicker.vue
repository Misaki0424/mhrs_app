<script setup lang="ts">
// 護石のスキルを選ぶ：頭の文字を打つと候補が出る。打つ前は「よく使うスキル」
import { computed, nextTick, ref } from 'vue'
import { filterSkillOptions, type CharmSkillOption } from '@/lib/charm-skills'

const model = defineModel<string | null>({ required: true })
const props = defineProps<{
  options: CharmSkillOption[]
  frequent: string[]
  label: string
  exclude?: string | null
  frequentLabel?: string
  /** 見つからない時の文（{q} が打った言葉になる） */
  notFound?: string
}>()

const query = ref('')
const input = ref<HTMLInputElement | null>(null)
const byId = computed(() => new Map(props.options.map((o) => [o.id, o])))
const selected = computed(() => (model.value ? byId.value.get(model.value) ?? null : null))
const candidates = computed(() =>
  (query.value
    ? filterSkillOptions(props.options, query.value)
    : props.frequent.map((id) => byId.value.get(id)).filter((o): o is CharmSkillOption => !!o)
  ).filter((o) => o.id !== props.exclude),
)

function pick(o: CharmSkillOption) {
  model.value = o.id
  query.value = ''
}
async function change() {
  model.value = null
  await nextTick()
  input.value?.focus()
}
</script>

<template>
  <div class="picker">
    <div v-if="selected" class="selected">
      <strong>{{ selected.name }}</strong>
      <button type="button" class="change" @click="change">変える</button>
    </div>
    <template v-else>
      <input
        ref="input"
        v-model="query"
        class="input"
        type="text"
        :aria-label="label"
        placeholder="頭の文字を入れる（ひらがなでOK）"
        autocomplete="off"
      />
      <p v-if="!query && candidates.length" class="hint">{{ frequentLabel ?? 'よく使うスキル' }}</p>
      <div v-if="candidates.length" class="chips">
        <button v-for="o in candidates" :key="o.id" type="button" class="chip" @click="pick(o)">{{ o.name }}</button>
      </div>
      <p v-else-if="query" class="hint">{{ (notFound ?? '「{q}」は護石に付くスキルにありません').replace('{q}', query) }}</p>
    </template>
  </div>
</template>

<style scoped>
.picker { display: flex; flex-direction: column; gap: 8px; }
.selected { display: flex; align-items: center; gap: 12px; min-height: 44px; }
.selected strong { font-size: 16px; }
.change { border: none; background: transparent; color: var(--accent-ink); font-size: 13px; text-decoration: underline; cursor: pointer; padding: 4px; }
.hint { margin: 0; font-size: 12px; color: var(--text-sub); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  min-height: 36px; padding: 0 12px; border-radius: var(--radius-s); border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 14px; cursor: pointer;
}
.chip:hover { background: var(--btn2-hover); }
</style>
