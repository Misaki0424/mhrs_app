// 手持ちの記録の読み書き（Supabase）。どの表も、本人の行しか読み書きできない（RLS）
import { supabase } from './supabase'
import { sortSlots, type Charm, type CharmInput } from './charm'

interface CharmRow {
  id: string
  skill1_id: string
  skill1_lv: number
  skill2_id: string | null
  skill2_lv: number | null
  slots: number[]
  memo: string
  created_at: string
}

const CHARM_COLUMNS = 'id, skill1_id, skill1_lv, skill2_id, skill2_lv, slots, memo, created_at'

const toCharm = (r: CharmRow): Charm => ({
  id: r.id,
  skill1Id: r.skill1_id,
  skill1Lv: r.skill1_lv,
  skill2Id: r.skill2_id,
  skill2Lv: r.skill2_lv,
  slots: sortSlots(r.slots),
  memo: r.memo,
  createdAt: r.created_at,
})
const toRow = (c: CharmInput) => ({
  skill1_id: c.skill1Id,
  skill1_lv: c.skill1Lv,
  skill2_id: c.skill2Id || null,
  skill2_lv: c.skill2Id ? c.skill2Lv : null,
  slots: sortSlots(c.slots),
  memo: c.memo.trim(),
})

function fail(what: string): never {
  throw new Error(`${what}できませんでした。通信のよい所でもう一度お試しください`)
}

export async function fetchCharms(): Promise<Charm[]> {
  const { data, error } = await supabase.from('charms').select(CHARM_COLUMNS).order('created_at', { ascending: false })
  if (error) fail('護石を読み込み')
  return (data as CharmRow[]).map(toCharm)
}
export async function insertCharm(c: CharmInput): Promise<Charm> {
  const { data, error } = await supabase.from('charms').insert(toRow(c)).select(CHARM_COLUMNS).single()
  if (error) fail('護石を保存')
  return toCharm(data as CharmRow)
}
export async function updateCharm(id: string, c: CharmInput): Promise<Charm> {
  const { data, error } = await supabase.from('charms').update(toRow(c)).eq('id', id).select(CHARM_COLUMNS).single()
  if (error) fail('護石を保存')
  return toCharm(data as CharmRow)
}
export async function deleteCharm(id: string): Promise<void> {
  const { error } = await supabase.from('charms').delete().eq('id', id)
  if (error) fail('護石を消')
}

export async function fetchDecorations(): Promise<Map<string, number>> {
  const { data, error } = await supabase.from('owned_decorations').select('deco_id, count')
  if (error) fail('珠を読み込み')
  return new Map((data as { deco_id: string; count: number }[]).map((r) => [r.deco_id, r.count]))
}
/** 珠の個数をまとめて保存（なければ作る・あれば直す） */
export async function saveDecorations(userId: string, counts: Map<string, number>): Promise<void> {
  const rows = [...counts].map(([deco_id, count]) => ({ user_id: userId, deco_id, count }))
  if (!rows.length) return
  const { error } = await supabase.from('owned_decorations').upsert(rows, { onConflict: 'user_id,deco_id' })
  if (error) fail('珠を保存')
}

export interface MonsterNote {
  tags: string[]
  memo: string
}
export async function fetchNote(monsterId: string): Promise<MonsterNote | null> {
  const { data, error } = await supabase.from('monster_notes').select('tags, memo').eq('monster_id', monsterId).maybeSingle()
  if (error) fail('メモを読み込み')
  return (data as MonsterNote | null) ?? null
}
export async function saveNote(userId: string, monsterId: string, note: MonsterNote): Promise<void> {
  const { error } = await supabase
    .from('monster_notes')
    .upsert({ user_id: userId, monster_id: monsterId, tags: note.tags, memo: note.memo.trim() }, { onConflict: 'user_id,monster_id' })
  if (error) fail('メモを保存')
}
