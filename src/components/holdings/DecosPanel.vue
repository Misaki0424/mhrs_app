<script setup lang="ts">
// 手持ちの珠：スロット Lv ごとの一覧で ＋／－。「全部を上限にする」から、持っていない珠だけ減らしてもよい
import WishButton from '@/components/gear/WishButton.vue'
import { computed, onMounted, ref, shallowRef } from 'vue'
import { SectionTitle, UiButton, UiSegmented } from '@/components/ui'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useHoldingsStore } from '@/stores/holdings'
import { loadDecorations, loadSearchIndex, loadSkills } from '@/data/load'
import type { Decoration, Skill } from '@/data/types'
import { decoCap } from '@/lib/charm'
import { normalizeQuery } from '@/lib/search'

const store = useHoldingsStore()
const decos = shallowRef<Decoration[]>([])
const skills = shallowRef(new Map<string, Skill>())
const reading = shallowRef(new Map<string, string>())
onMounted(async () => {
  const [d, s, index] = await Promise.all([loadDecorations(), loadSkills(), loadSearchIndex()])
  decos.value = d
  skills.value = new Map(s.map((x) => [x.id, x]))
  reading.value = new Map(index.filter((r) => r[0] === 'skill').map((r) => [r[1], normalizeQuery(r[3])]))
})

const capOf = (d: Decoration) => decoCap(skills.value.get(d.skillId)?.maxLevel ?? 1, d.skillLv)
const countOf = (d: Decoration) => store.decos.get(d.id) ?? 0

type Show = 'all' | 'owned'
const show = ref<Show>('all')
const showOptions = [
  { value: 'all' as Show, label: 'すべて' },
  { value: 'owned' as Show, label: '持っている珠' },
]
const filter = ref('')
const groups = computed(() => {
  const q = normalizeQuery(filter.value)
  const list = decos.value.filter((d) => {
    if (show.value === 'owned' && !countOf(d)) return false
    if (!q) return true
    const skill = skills.value.get(d.skillId)
    return (
      normalizeQuery(d.name).includes(q) ||
      normalizeQuery(skill?.name ?? '').includes(q) ||
      (reading.value.get(d.skillId) ?? '').startsWith(q)
    )
  })
  return [1, 2, 3, 4]
    .map((lv) => ({ lv, list: list.filter((d) => d.slotLv === lv).sort((a, b) => a.name.localeCompare(b.name, 'ja')) }))
    .filter((g) => g.list.length)
})
const ownedKinds = computed(() => decos.value.filter((d) => countOf(d) > 0).length)

const askFill = ref(false)
function fillAll() {
  askFill.value = false
  store.setManyDecos(new Map(decos.value.map((d) => [d.id, capOf(d)])))
}

const SAVE_LABEL = { idle: '', saving: '保存中…', saved: '保存しました', error: '保存できませんでした' }
</script>

<template>
  <div class="panel">
    <div class="tools">
      <input v-model="filter" class="input filter" type="search" placeholder="珠・スキルでしぼる（ひらがなでOK）" aria-label="珠・スキルでしぼる" />
      <UiSegmented v-model="show" :options="showOptions" label="表示する珠" />
    </div>
    <div class="tools">
      <span class="sub">{{ ownedKinds }} 種類を持っている</span>
      <span class="save" :class="store.decoSave" role="status">{{ SAVE_LABEL[store.decoSave] }}</span>
      <UiButton v-if="store.decoSave === 'error'" size="sm" @click="store.flushDecos">もう一度保存</UiButton>
      <span class="grow" />
      <UiButton size="sm" variant="ghost" @click="askFill = true">全部を上限にする</UiButton>
    </div>

    <p v-if="!groups.length" class="sub">{{ show === 'owned' ? 'まだ珠を持っていません。' : '見つかりませんでした。' }}</p>

    <section v-for="g in groups" :key="g.lv" class="group">
      <SectionTitle><template #title>スロット Lv{{ g.lv }}（{{ g.list.length }}）</template></SectionTitle>
      <ul class="list">
        <li v-for="d in g.list" :key="d.id" class="row" :class="{ owned: countOf(d) > 0 }">
          <span class="name">
            <RouterLink :to="`/deco/${d.id}`" class="deco-link">{{ d.name }}</RouterLink>
            <span class="skill">{{ skills.get(d.skillId)?.name }} Lv{{ d.skillLv }}・上限の目安 {{ capOf(d) }}</span>
          </span>
          <span class="stepper">
            <button type="button" :aria-label="`${d.name}を1つ減らす`" :disabled="countOf(d) <= 0" @click="store.setDeco(d.id, countOf(d) - 1)">−</button>
            <input
              :value="countOf(d)"
              type="number"
              inputmode="numeric"
              min="0"
              max="999"
              :aria-label="`${d.name}の数`"
              @change="store.setDeco(d.id, Number(($event.target as HTMLInputElement).value))"
            />
            <button type="button" :aria-label="`${d.name}を1つ増やす`" @click="store.setDeco(d.id, countOf(d) + 1)">＋</button>
          </span>
          <WishButton kind="deco" :target-id="d.id" :name="d.name" />
        </li>
      </ul>
    </section>

    <ConfirmDialog
      v-if="askFill"
      title="全部の珠を上限の目安にしますか？"
      text="そのスキルの最大Lvに届く数にそろえます（今の数は上書きされます）。そのあと、持っていない珠だけ減らしてください。"
      confirm-label="上限にする"
      :danger="false"
      @confirm="fillAll"
      @cancel="askFill = false"
    />
  </div>
</template>

<style scoped>
.panel { display: flex; flex-direction: column; gap: var(--sp-item); }
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.filter { flex: 1; min-width: 200px; max-width: 420px; }
.grow { flex: 1; }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.save { font-size: 12px; color: var(--text-sub); }
.save.saved { color: var(--success); }
.save.error { color: var(--danger-text); }
.group { display: flex; flex-direction: column; gap: var(--sp-item); margin-top: var(--sp-item); }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list li + li { border-top: 1px solid var(--border-weak); }
.row { display: flex; align-items: center; gap: 12px; padding: 8px 10px 8px 14px; min-height: 56px; color: var(--card-sub); }
.row.owned { color: var(--card-text); }
.name { flex: 1; display: flex; flex-direction: column; gap: 2px; font-size: 14px; min-width: 0; }
.skill { font-size: 12px; color: var(--card-sub); }
.stepper { display: inline-flex; align-items: center; gap: 4px; }
.stepper button {
  width: 40px; height: 40px; border-radius: var(--radius-s); border: 1px solid var(--btn2-border);
  background: var(--btn2-bg); color: var(--btn2-text); font-size: 18px; cursor: pointer;
}
.stepper button:disabled { opacity: 0.4; cursor: default; }
.stepper input {
  width: 52px; height: 40px; text-align: center; font-size: 16px; font-weight: 700;
  border: 1px solid var(--border-strong); border-radius: var(--radius-s); background: var(--surface-2); color: var(--text);
}
.deco-link { color: inherit; }
</style>
