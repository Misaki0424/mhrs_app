<script setup lang="ts">
// 傀異錬成で変わった分を入れる：スロット・スキルの増減・防御力
import { computed, ref, watch } from 'vue'
import { UiButton } from '@/components/ui'
import NumberButtons from '@/components/holdings/NumberButtons.vue'
import SkillPicker from '@/components/holdings/SkillPicker.vue'
import type { ArmorPiece } from '@/data/types'
import { cleanAugment, type Augment } from '@/lib/gear'
import { sortSlots } from '@/lib/charm'
import type { CharmSkillOption } from '@/lib/charm-skills'

const props = defineProps<{ piece: ArmorPiece; augment: Augment; options: CharmSkillOption[]; skillName: ReadonlyMap<string, string>; busy?: boolean }>()
const emit = defineEmits<{ save: [a: Augment]; cancel: [] }>()

const slots = ref<[number, number, number]>(sortSlots(props.augment.slots ?? props.piece.slots))
const deltas = ref<{ skillId: string; lv: number }[]>((props.augment.skills ?? []).map((s) => ({ ...s })))
const def = ref<number>(props.augment.def ?? 0)
const adding = ref<string | null>(null)

watch(adding, (id) => {
  if (!id) return
  adding.value = null
  if (!deltas.value.some((d) => d.skillId === id)) deltas.value.push({ skillId: id, lv: 1 })
})
const baseLv = (id: string) => props.piece.skills.find((s) => s.skillId === id)?.lv ?? 0
const step = (i: number, d: number) => {
  const x = deltas.value[i]!
  // 元の Lv より下には減らせない
  x.lv = Math.max(-baseLv(x.skillId), Math.min(7, x.lv + d))
}
// 元から付いているスキルは「減る」をすぐ選べるように並べる
const baseSkills = computed(() => props.piece.skills.filter((s) => !deltas.value.some((d) => d.skillId === s.skillId)))
const slotLabels = { 0: 'ー' }
const result = computed(() => cleanAugment({ slots: [...slots.value], skills: deltas.value, def: def.value }, props.piece))
function reset() {
  slots.value = sortSlots(props.piece.slots)
  deltas.value = []
  def.value = 0
}
</script>

<template>
  <div class="aug">
    <div class="field">
      <span class="label">錬成後のスロット（元は {{ sortSlots(piece.slots).map((n) => n || 'ー').join('-') }}）</span>
      <NumberButtons v-for="i in [0, 1, 2]" :key="i" :model-value="slots[i] ?? 0" @update:model-value="(v: number | null) => (slots[i] = v ?? 0)" :values="[0, 1, 2, 3, 4]" :labels="slotLabels" :label="`スロット${i + 1}`" />
    </div>

    <div class="field">
      <span class="label">スキルの増減</span>
      <ul v-if="deltas.length" class="deltas">
        <li v-for="(d, i) in deltas" :key="d.skillId">
          <span class="name">{{ skillName.get(d.skillId) ?? d.skillId }}</span>
          <span class="stepper">
            <button type="button" aria-label="減らす" :disabled="d.lv <= -baseLv(d.skillId)" @click="step(i, -1)">−</button>
            <b :class="d.lv > 0 ? 'up' : d.lv < 0 ? 'down' : ''">{{ d.lv > 0 ? `+${d.lv}` : d.lv }}</b>
            <button type="button" aria-label="増やす" :disabled="d.lv >= 7" @click="step(i, 1)">＋</button>
          </span>
          <button type="button" class="x" aria-label="この増減をやめる" @click="deltas.splice(i, 1)">✕</button>
        </li>
      </ul>
      <div v-if="baseSkills.length" class="chips">
        <span class="hint">元のスキルを減らす：</span>
        <button v-for="s in baseSkills" :key="s.skillId" type="button" class="chip" @click="deltas.push({ skillId: s.skillId, lv: -1 })">
          {{ skillName.get(s.skillId) }} −1
        </button>
      </div>
      <SkillPicker v-model="adding" :options="options" :frequent="[]" label="増えたスキル" not-found="「{q}」というスキルはありません" />
    </div>

    <label class="field def">
      <span class="label">増えた防御力</span>
      <input v-model.number="def" class="input" type="number" inputmode="numeric" min="-200" max="200" />
    </label>

    <div class="actions">
      <UiButton variant="primary" :disabled="busy" @click="emit('save', result)">保存</UiButton>
      <UiButton variant="ghost" :disabled="busy" @click="reset">錬成なしに戻す</UiButton>
      <UiButton variant="ghost" :disabled="busy" @click="emit('cancel')">やめる</UiButton>
    </div>
  </div>
</template>

<style scoped>
.aug { display: flex; flex-direction: column; gap: 14px; padding: 12px 14px; background: var(--card-hi); border-radius: var(--radius-s); }
.field { display: flex; flex-direction: column; gap: 6px; }
.label { font-size: 13px; font-weight: 700; }
.deltas { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.deltas li { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.deltas .name { flex: 1; }
.stepper { display: inline-flex; align-items: center; gap: 4px; }
.stepper button, .x {
  width: 36px; height: 36px; border-radius: var(--radius-s); border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 15px; cursor: pointer;
}
.stepper button:disabled { opacity: 0.35; }
.stepper b { min-width: 2.2em; text-align: center; }
.up { color: var(--success); }
.down { color: var(--danger-text); }
.chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.hint { font-size: 12px; color: var(--text-sub); }
.chip { min-height: 32px; padding: 0 10px; border-radius: var(--radius-s); border: 1px solid var(--btn2-border); background: var(--btn2-bg); color: var(--btn2-text); font-size: 13px; cursor: pointer; }
.def .input { max-width: 120px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
