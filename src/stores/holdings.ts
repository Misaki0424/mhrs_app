// 手持ち（護石・珠・防具・武器・欲しいもの）。画面にはすぐ反映し、保存は裏で行う
import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { useAuthStore } from './auth'
import type { Charm, CharmInput } from '@/lib/charm'
import type { Augment, Wish, WishKind } from '@/lib/gear'
import * as repo from '@/lib/holdings-repo'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

export const useHoldingsStore = defineStore('holdings', () => {
  const auth = useAuthStore()
  const charms = ref<Charm[]>([])
  const decos = ref(new Map<string, number>())
  const loaded = ref(false)
  const loadError = ref('')
  const decoSave = ref<SaveState>('idle')
  const armor = ref(new Map<string, Augment>())
  const weaponMarks = ref(new Set<string>())
  const wishes = ref<Wish[]>([])
  const checked = ref(new Set<string>())
  /** 防具・武器・欲しいものの保存に失敗した時の知らせ */
  const actionError = ref('')
  let loading: Promise<void> | null = null

  // ログアウト・別の人でログインした時は、前の人の記録を消す
  watch(
    () => auth.session?.user.id,
    () => {
      charms.value = []
      decos.value = new Map()
      armor.value = new Map()
      weaponMarks.value = new Set()
      wishes.value = []
      checked.value = new Set()
      loaded.value = false
      loading = null
    },
  )

  function load(): Promise<void> {
    if (loaded.value) return Promise.resolve()
    loading ??= (async () => {
      loadError.value = ''
      try {
        const [c, d, a, w, wi, ch] = await Promise.all([
          repo.fetchCharms(),
          repo.fetchDecorations(),
          repo.fetchArmor(),
          repo.fetchWeaponMarks(),
          repo.fetchWishes(),
          repo.fetchChecked(),
        ])
        charms.value = c
        decos.value = d
        armor.value = a
        weaponMarks.value = w
        wishes.value = wi
        checked.value = ch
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

  // 防具・武器・欲しいもの：画面はすぐ変え、保存に失敗したら元に戻して知らせる
  async function optimistic(apply: () => () => void, save: (uid: string) => Promise<void>) {
    const uid = auth.session?.user.id
    if (!uid) return
    actionError.value = ''
    const undo = apply()
    try {
      await save(uid)
    } catch (e) {
      undo()
      actionError.value = e instanceof Error ? e.message : '保存できませんでした'
    }
  }

  /** 防具を「持っている」にする・外す（まとめて） */
  function setArmorOwned(ids: string[], on: boolean) {
    const targets = ids.filter((id) => armor.value.has(id) !== on)
    if (!targets.length) return Promise.resolve()
    return optimistic(
      () => {
        const before = armor.value
        const next = new Map(before)
        for (const id of targets) on ? next.set(id, {}) : next.delete(id)
        armor.value = next
        return () => (armor.value = before)
      },
      (uid) => (on ? repo.saveArmor(uid, targets.map((armorId) => ({ armorId, augment: {} }))) : repo.deleteArmor(targets)),
    )
  }
  function setAugment(id: string, augment: Augment) {
    return optimistic(
      () => {
        const before = armor.value
        armor.value = new Map(before).set(id, augment)
        return () => (armor.value = before)
      },
      (uid) => repo.saveArmor(uid, [{ armorId: id, augment }]),
    )
  }
  /** 武器の「ここまで持ってる」 */
  function toggleWeapon(id: string) {
    const on = !weaponMarks.value.has(id)
    return optimistic(
      () => {
        const before = weaponMarks.value
        const next = new Set(before)
        on ? next.add(id) : next.delete(id)
        weaponMarks.value = next
        return () => (weaponMarks.value = before)
      },
      (uid) => repo.setWeaponMark(uid, id, on),
    )
  }
  async function addWishes(items: { kind: WishKind; targetId: string }[]) {
    const fresh = items.filter((i) => !wishes.value.some((w) => w.kind === i.kind && w.targetId === i.targetId))
    if (!fresh.length) return
    actionError.value = ''
    try {
      const saved = await repo.insertWishes(fresh)
      wishes.value = [...saved, ...wishes.value]
    } catch (e) {
      actionError.value = e instanceof Error ? e.message : '保存できませんでした'
    }
  }
  function removeWish(id: string) {
    return optimistic(
      () => {
        const before = wishes.value
        wishes.value = before.filter((w) => w.id !== id)
        return () => (wishes.value = before)
      },
      () => repo.deleteWish(id),
    )
  }
  const wishOf = (kind: WishKind, targetId: string) => wishes.value.find((w) => w.kind === kind && w.targetId === targetId) ?? null
  function toggleWish(kind: WishKind, targetId: string) {
    const w = wishOf(kind, targetId)
    return w ? removeWish(w.id) : addWishes([{ kind, targetId }])
  }
  function toggleChecked(key: string) {
    const on = !checked.value.has(key)
    return optimistic(
      () => {
        const before = checked.value
        const next = new Set(before)
        on ? next.add(key) : next.delete(key)
        checked.value = next
        return () => (checked.value = before)
      },
      (uid) => repo.setChecked(uid, key, on),
    )
  }

  return {
    charms, decos, armor, weaponMarks, wishes, checked, loaded, loadError, decoSave, actionError,
    load, addCharm, editCharm, removeCharm, setDeco, setManyDecos, flushDecos,
    setArmorOwned, setAugment, toggleWeapon, addWishes, removeWish, wishOf, toggleWish, toggleChecked,
  }
})
