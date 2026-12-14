// 装備セット：保存したもの（Supabase）と、いまくんでいる途中のもの（スマホの中に置く）
import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useAuthStore } from './auth'
import * as repo from '@/lib/holdings-repo'
import { emptyDraft, type Loadout, type LoadoutDraft } from '@/lib/loadout'

const DRAFT_KEY = 'mhrs:build-draft'

function readDraft(uid: string | undefined): LoadoutDraft | null {
  if (!uid) return null
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as { uid?: string; draft?: LoadoutDraft } | null
    // 別の人の途中のものは使わない
    if (!raw || raw.uid !== uid || !raw.draft) return null
    return { ...emptyDraft(), ...raw.draft, armor: { ...emptyDraft().armor, ...raw.draft.armor } }
  } catch {
    return null
  }
}

export const useLoadoutsStore = defineStore('loadouts', () => {
  const auth = useAuthStore()
  const list = ref<Loadout[]>([])
  const loaded = ref(false)
  const loadError = ref('')
  const draft = ref<LoadoutDraft>(readDraft(auth.session?.user.id) ?? emptyDraft())
  let loading: Promise<void> | null = null

  watch(
    () => auth.session?.user.id,
    (uid) => {
      list.value = []
      loaded.value = false
      loading = null
      draft.value = readDraft(uid) ?? emptyDraft()
    },
  )
  watch(
    draft,
    (d) => {
      const uid = auth.session?.user.id
      if (uid) localStorage.setItem(DRAFT_KEY, JSON.stringify({ uid, draft: d }))
    },
    { deep: true },
  )

  function load(): Promise<void> {
    if (loaded.value) return Promise.resolve()
    loading ??= (async () => {
      loadError.value = ''
      try {
        list.value = await repo.fetchLoadouts()
        loaded.value = true
        // 途中のものが、もう消したセットを指していたら「新しいセット」に
        const id = draft.value.id
        if (id && !list.value.some((l) => l.id === id)) draft.value = { ...draft.value, id: null }
      } catch (e) {
        loadError.value = e instanceof Error ? e.message : '読み込めませんでした'
        loading = null
      }
    })()
    return loading
  }

  async function save(): Promise<Loadout> {
    const saved = await repo.saveLoadout(draft.value)
    list.value = [saved, ...list.value.filter((l) => l.id !== saved.id)]
    draft.value = copy(saved)
    return saved
  }
  async function remove(id: string) {
    await repo.deleteLoadout(id)
    list.value = list.value.filter((l) => l.id !== id)
    if (draft.value.id === id) draft.value = emptyDraft()
  }
  function open(l: Loadout) {
    draft.value = copy(l)
  }
  function startNew(monsterIds: string[] = []) {
    draft.value = emptyDraft(monsterIds)
  }

  return { list, loaded, loadError, draft, load, save, remove, open, startNew }
})

function copy(l: LoadoutDraft): LoadoutDraft {
  return {
    id: l.id,
    name: l.name,
    weaponId: l.weaponId,
    armor: { ...l.armor },
    charmId: l.charmId,
    wants: l.wants.map((w) => ({ ...w })),
    monsterIds: [...l.monsterIds],
  }
}
