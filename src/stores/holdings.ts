// 手持ち（護石・珠）。画面にはすぐ反映し、保存は裏で行う
import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useAuthStore } from './auth'
import type { Charm, CharmInput } from '@/lib/charm'
import * as repo from '@/lib/holdings-repo'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

export const useHoldingsStore = defineStore('holdings', () => {
  const auth = useAuthStore()
  const charms = ref<Charm[]>([])
  const decos = ref(new Map<string, number>())
  const loaded = ref(false)
  const loadError = ref('')
  const decoSave = ref<SaveState>('idle')
  let loading: Promise<void> | null = null

  // ログアウト・別の人でログインした時は、前の人の記録を消す
  watch(
    () => auth.session?.user.id,
    () => {
      charms.value = []
      decos.value = new Map()
      loaded.value = false
      loading = null
    },
  )

  function load(): Promise<void> {
    if (loaded.value) return Promise.resolve()
    loading ??= (async () => {
      loadError.value = ''
      try {
        const [c, d] = await Promise.all([repo.fetchCharms(), repo.fetchDecorations()])
        charms.value = c
        decos.value = d
        loaded.value = true
      } catch (e) {
        loadError.value = e instanceof Error ? e.message : '読み込めませんでした'
        loading = null
      }
    })()
    return loading
  }

  async function addCharm(input: CharmInput) {
    const saved = await repo.insertCharm(input)
    charms.value = [saved, ...charms.value]
    return saved
  }
  async function editCharm(id: string, input: CharmInput) {
    const saved = await repo.updateCharm(id, input)
    charms.value = charms.value.map((c) => (c.id === id ? saved : c))
  }
  async function removeCharm(id: string) {
    await repo.deleteCharm(id)
    charms.value = charms.value.filter((c) => c.id !== id)
  }

  // 珠：押すたびに保存すると多すぎるので、少し待ってからまとめて保存する
  const pending = new Map<string, number>()
  let timer: ReturnType<typeof setTimeout> | null = null
  function setDeco(id: string, count: number) {
    const n = Math.max(0, Math.min(999, Math.trunc(count) || 0))
    const next = new Map(decos.value)
    next.set(id, n)
    decos.value = next
    pending.set(id, n)
    decoSave.value = 'saving'
    if (timer) clearTimeout(timer)
    timer = setTimeout(flushDecos, 700)
  }
  function setManyDecos(counts: Map<string, number>) {
    for (const [id, n] of counts) setDeco(id, n)
  }
  async function flushDecos() {
    timer = null
    const uid = auth.session?.user.id
    if (!uid || !pending.size) return
    const batch = new Map(pending)
    pending.clear()
    try {
      await repo.saveDecorations(uid, batch)
      if (!pending.size) decoSave.value = 'saved'
    } catch {
      // 失敗した分は、次に押した時か「もう一度保存」でまた送る
      for (const [id, n] of batch) if (!pending.has(id)) pending.set(id, n)
      decoSave.value = 'error'
    }
  }

  return { charms, decos, loaded, loadError, decoSave, load, addCharm, editCharm, removeCharm, setDeco, setManyDecos, flushDecos }
})
