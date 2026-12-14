<script setup lang="ts">
// 護石を入れる・直す。スキルは頭の文字で選び、Lv とスロットは押すだけ
import { computed, ref, watch } from 'vue'
import { UiButton } from '@/components/ui'
import SkillPicker from './SkillPicker.vue'
import NumberButtons from './NumberButtons.vue'
import { charmProblems, sortSlots, type CharmInput } from '@/lib/charm'
import type { CharmSkillOption } from '@/lib/charm-skills'

const props = defineProps<{
  options: CharmSkillOption[]
  frequent: string[]
  initial?: CharmInput | null
  /** 直している時 true（「消す」を出す） */
  editing?: boolean
  busy?: boolean
  error?: string
}>()
const emit = defineEmits<{ save: [input: CharmInput, keepOpen: boolean]; cancel: []; delete: [] }>()

const skill1 = ref<string | null>(null)
const lv1 = ref<number | null>(null)
const skill2 = ref<string | null>(null)
const lv2 = ref<number | null>(null)
const slot = ref<[number, number, number]>([0, 0, 0])
const memo = ref('')
const tried = ref(false)

function reset(c?: CharmInput | null) {
  skill1.value = c?.skill1Id ?? null
  lv1.value = c?.skill1Lv ?? null
  skill2.value = c?.skill2Id ?? null
  lv2.value = c?.skill2Lv ?? null
  slot.value = c ? [...sortSlots(c.slots)] : [0, 0, 0]
  memo.value = c?.memo ?? ''
  tried.value = false
}
watch(() => props.initial, reset, { immediate: true })

const maxOf = computed(() => new Map(props.options.map((o) => [o.id, o.maxLevel])))
const levels = (id: string | null) => Array.from({ length: (id && maxOf.value.get(id)) || 0 }, (_, i) => i + 1)
// スキルを選んだら Lv を合わせる（Lv が1つしかなければ自動で選ぶ）
watch(skill1, (id) => {
  const max = (id && maxOf.value.get(id)) || 0
  if (lv1.value === null || lv1.value > max) lv1.value = max === 1 ? 1 : null
})
watch(skill2, (id) => {
  const max = (id && maxOf.value.get(id)) || 0
  if (!id) lv2.value = null
  else if (lv2.value === null || lv2.value > max) lv2.value = max === 1 ? 1 : null
})

const input = computed<CharmInput>(() => ({
  skill1Id: skill1.value ?? '',
  skill1Lv: lv1.value ?? 0,
  skill2Id: skill2.value,
  skill2Lv: skill2.value ? lv2.value : null,
  slots: sortSlots(slot.value),
  memo: memo.value,
}))
const problems = computed(() => charmProblems(input.value, maxOf.value))

const SLOT_VALUES = [0, 1, 2, 3, 4]
const SLOT_LABELS: Record<number, string> = { 0: 'ー' }
function setSlot(i: number, v: number | null) {
  const next = [...slot.value] as [number, number, number]
  next[i] = v ?? 0
  slot.value = next
}

function save(keepOpen: boolean) {
  tried.value = true
  if (problems.value.length) return
  emit('save', input.value, keepOpen)
}
defineExpose({ reset })
</script>

<template>
  <form class="editor" @submit.prevent="save(false)">
    <div class="field">
      <span class="label">スキル1</span>
      <SkillPicker v-model="skill1" :options="options" :frequent="frequent" :exclude="skill2" label="スキル1" />
      <NumberButtons v-if="skill1" v-model="lv1" :values="levels(skill1)" label="スキル1のLv" />
    </div>

    <div class="field">
      <span class="label">スキル2 <span class="opt">（なければ空のまま）</span></span>
      <SkillPicker v-model="skill2" :options="options" :frequent="frequent" :exclude="skill1" label="スキル2" />
      <NumberButtons v-if="skill2" v-model="lv2" :values="levels(skill2)" label="スキル2のLv" />
    </div>

    <div class="field">
      <span class="label">スロット</span>
      <div class="slots">
        <NumberButtons
          v-for="i in [0, 1, 2]"
          :key="i"
          :model-value="slot[i]!"
          :values="SLOT_VALUES"
          :labels="SLOT_LABELS"
          :label="`スロット${i + 1}`"
          @update:model-value="(v) => setSlot(i, v)"
        />
      </div>
    </div>

    <label class="field">
      <span class="label">メモ <span class="opt">（なくてよい）</span></span>
      <input v-model="memo" class="input" type="text" maxlength="200" aria-label="メモ" />
    </label>

    <ul v-if="tried && problems.length" class="problems" role="alert">
      <li v-for="p in problems" :key="p">{{ p }}</li>
    </ul>
    <p v-if="error" class="problems" role="alert">{{ error }}</p>

    <div class="actions">
      <UiButton variant="primary" type="submit" :disabled="busy">保存</UiButton>
      <UiButton v-if="!editing" :disabled="busy" @click="save(true)">保存して次を入れる</UiButton>
      <UiButton variant="ghost" :disabled="busy" @click="emit('cancel')">やめる</UiButton>
      <span class="grow" />
      <UiButton v-if="editing" variant="danger" :disabled="busy" @click="emit('delete')">消す</UiButton>
    </div>
  </form>
</template>

<style scoped>
.editor { display: flex; flex-direction: column; gap: var(--sp-pad); padding: var(--sp-pad); background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.field { display: flex; flex-direction: column; gap: 8px; }
.label { font-size: 13px; font-weight: 700; color: var(--card-text); }
.opt { font-weight: 400; color: var(--card-sub); font-size: 12px; }
.slots { display: flex; flex-direction: column; gap: 6px; }
.problems { margin: 0; padding-left: 1.2em; color: var(--danger-text); font-size: 13px; }
p.problems { padding-left: 0; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.grow { flex: 1; }
</style>
