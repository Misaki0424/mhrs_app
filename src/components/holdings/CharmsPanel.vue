<script setup lang="ts">
// 手持ちの護石：一覧と、入れる・直す・消す
import { computed, onMounted, ref, shallowRef } from 'vue'
import { UiButton } from '@/components/ui'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import CharmEditor from './CharmEditor.vue'
import { useHoldingsStore } from '@/stores/holdings'
import { loadAlchemy, loadSearchIndex, loadSkills } from '@/data/load'
import { charmSkillOptions, type CharmSkillOption } from '@/lib/charm-skills'
import { frequentSkills, sameCharm, slotLabel, type Charm, type CharmInput } from '@/lib/charm'
import { normalizeQuery } from '@/lib/search'

const store = useHoldingsStore()
const options = shallowRef<CharmSkillOption[]>([])
onMounted(async () => {
  const [skills, alchemy, index] = await Promise.all([loadSkills(), loadAlchemy(), loadSearchIndex()])
  options.value = charmSkillOptions(skills, alchemy, index)
})
const nameOf = computed(() => new Map(options.value.map((o) => [o.id, o.name])))
const frequent = computed(() => frequentSkills(store.charms))

// 入れる・直す
const mode = ref<'closed' | 'new' | 'edit'>('closed')
const target = ref<Charm | null>(null)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const editor = ref<InstanceType<typeof CharmEditor> | null>(null)
const askDelete = ref(false)

function openNew() {
  target.value = null
  error.value = ''
  mode.value = 'new'
}
function openEdit(c: Charm) {
  target.value = c
  error.value = ''
  mode.value = 'edit'
  window.scrollTo({ top: 0 })
}
// 同じ護石がもうある時は、1回目は知らせるだけ。もう一度押したら入れる
const dupWarned = ref('')
async function onSave(input: CharmInput, keepOpen: boolean) {
  const key = JSON.stringify(input)
  if (mode.value === 'new' && store.charms.some((c) => sameCharm(c, input)) && dupWarned.value !== key) {
    dupWarned.value = key
    error.value = '同じ護石がもうあります。もう1つ入れる時は、もう一度押してください'
    return
  }
  dupWarned.value = ''
  busy.value = true
  error.value = ''
  try {
    if (mode.value === 'edit' && target.value) await store.editCharm(target.value.id, input)
    else await store.addCharm(input)
    notice.value = '保存しました'
    if (keepOpen) editor.value?.reset(null)
    else mode.value = 'closed'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存できませんでした'
  } finally {
    busy.value = false
  }
}
async function onDelete() {
  askDelete.value = false
  if (!target.value) return
  busy.value = true
  try {
    await store.removeCharm(target.value.id)
    mode.value = 'closed'
    notice.value = '消しました'
  } catch (e) {
    error.value = e instanceof Error ? e.message : '消せませんでした'
  } finally {
    busy.value = false
  }
}

// 一覧：スキル名でしぼる
const filter = ref('')
const shown = computed(() => {
  const q = normalizeQuery(filter.value)
  if (!q) return store.charms
  return store.charms.filter((c) =>
    [c.skill1Id, c.skill2Id].some((id) => id && normalizeQuery(nameOf.value.get(id) ?? '').includes(q)),
  )
})
</script>

<template>
  <div class="panel">
    <div v-if="mode === 'closed'" class="top">
      <UiButton variant="primary" @click="openNew">護石を入れる</UiButton>
      <RouterLink to="/lab/scan" class="sub-link">カメラで読む（お試し）</RouterLink>
      <span v-if="notice" class="notice" role="status">{{ notice }}</span>
    </div>
    <CharmEditor
      v-else
      ref="editor"
      :options="options"
      :frequent="frequent"
      :initial="mode === 'edit' ? target : null"
      :editing="mode === 'edit'"
      :busy="busy"
      :error="error"
      @save="onSave"
      @cancel="mode = 'closed'"
      @delete="askDelete = true"
    />

    <div v-if="store.charms.length" class="list-head">
      <input v-model="filter" class="input filter" type="search" placeholder="スキルでしぼる" aria-label="スキルでしぼる" />
      <span class="count">{{ shown.length }} / {{ store.charms.length }} 個</span>
    </div>
    <p v-else-if="mode === 'closed'" class="sub">まだ護石がありません。「護石を入れる」から入れてください。</p>

    <ul v-if="shown.length" class="list">
      <li v-for="c in shown" :key="c.id">
        <button type="button" class="row" :class="{ current: mode === 'edit' && target?.id === c.id }" @click="openEdit(c)">
          <span class="skills">
            <span>{{ nameOf.get(c.skill1Id) ?? c.skill1Id }} <b>Lv{{ c.skill1Lv }}</b></span>
            <span v-if="c.skill2Id">{{ nameOf.get(c.skill2Id) ?? c.skill2Id }} <b>Lv{{ c.skill2Lv }}</b></span>
            <span v-if="c.memo" class="memo">{{ c.memo }}</span>
          </span>
          <span class="slots" :aria-label="`スロット ${slotLabel(c.slots)}`">{{ slotLabel(c.slots) }}</span>
        </button>
      </li>
    </ul>

    <ConfirmDialog
      v-if="askDelete"
      title="この護石を消しますか？"
      text="消した護石は元に戻せません。"
      confirm-label="消す"
      @confirm="onDelete"
      @cancel="askDelete = false"
    />
  </div>
</template>

<style scoped>
.panel { display: flex; flex-direction: column; gap: var(--sp-item); }
.top { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.sub-link { font-size: 13px; color: var(--accent-ink); }
.notice { font-size: 13px; color: var(--success); }
.sub { margin: 0; font-size: 13px; color: var(--text-sub); }
.list-head { display: flex; align-items: center; gap: 12px; margin-top: var(--sp-item); }
.filter { flex: 1; max-width: 360px; }
.count { font-size: 12px; color: var(--text-sub); white-space: nowrap; }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list li + li { border-top: 1px solid var(--border-weak); }
.row {
  width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 14px; min-height: 52px;
  border: none; background: transparent; color: var(--card-text); text-align: left; font-size: 14px; cursor: pointer;
}
.row:hover, .row.current { background: var(--card-hi); }
.skills { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.skills b { font-weight: 700; }
.memo { font-size: 12px; color: var(--card-sub); }
.slots { font-size: 15px; font-weight: 700; letter-spacing: 0.02em; white-space: nowrap; }
</style>
