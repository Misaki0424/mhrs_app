// 手持ちの記録の読み書き（Supabase）。どの表も、本人の行しか読み書きできない（RLS）
import { supabase } from './supabase'
import { sortSlots, type Charm, type CharmInput } from './charm'
import type { Want } from './build'
import type { Loadout, LoadoutDraft } from './loadout'
import type { Augment, Wish, WishKind } from './gear'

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

// ---------------------------------------------------------------- 装備セット
interface LoadoutRow {
  id: string
  name: string
  weapon_id: string | null
  head_id: string | null
  chest_id: string | null
  arm_id: string | null
  waist_id: string | null
  leg_id: string | null
  charm_id: string | null
  skills: Want[]
  monster_ids: string[]
  updated_at: string
}
const LOADOUT_COLUMNS = 'id, name, weapon_id, head_id, chest_id, arm_id, waist_id, leg_id, charm_id, skills, monster_ids, updated_at'

const toLoadout = (r: LoadoutRow): Loadout => ({
  id: r.id,
  name: r.name,
  weaponId: r.weapon_id,
  armor: { head: r.head_id, chest: r.chest_id, arm: r.arm_id, waist: r.waist_id, leg: r.leg_id },
  charmId: r.charm_id,
  wants: Array.isArray(r.skills) ? r.skills.map((s) => ({ skillId: String(s.skillId), lv: Number(s.lv) })) : [],
  monsterIds: r.monster_ids ?? [],
  updatedAt: r.updated_at,
})
const toLoadoutRow = (d: LoadoutDraft) => ({
  name: d.name.trim(),
  weapon_id: d.weaponId,
  head_id: d.armor.head,
  chest_id: d.armor.chest,
  arm_id: d.armor.arm,
  waist_id: d.armor.waist,
  leg_id: d.armor.leg,
  charm_id: d.charmId,
  skills: d.wants.map((w) => ({ skillId: w.skillId, lv: w.lv })),
  monster_ids: d.monsterIds,
})

export async function fetchLoadouts(): Promise<Loadout[]> {
  const { data, error } = await supabase.from('loadouts').select(LOADOUT_COLUMNS).order('updated_at', { ascending: false })
  if (error) fail('装備セットを読み込み')
  return (data as LoadoutRow[]).map(toLoadout)
}
export async function saveLoadout(d: LoadoutDraft): Promise<Loadout> {
  const q = d.id
    ? supabase.from('loadouts').update(toLoadoutRow(d)).eq('id', d.id)
    : supabase.from('loadouts').insert(toLoadoutRow(d))
  const { data, error } = await q.select(LOADOUT_COLUMNS).single()
  if (error) fail('装備セットを保存')
  return toLoadout(data as LoadoutRow)
}
export async function deleteLoadout(id: string): Promise<void> {
  const { error } = await supabase.from('loadouts').delete().eq('id', id)
  if (error) fail('装備セットを消')
}

// ---------------------------------------------------------------- 防具・武器・欲しいもの
export async function fetchArmor(): Promise<Map<string, Augment>> {
  const { data, error } = await supabase.from('owned_armor').select('armor_id, augment')
  if (error) fail('防具を読み込み')
  return new Map((data as { armor_id: string; augment: Augment | null }[]).map((r) => [r.armor_id, r.augment ?? {}]))
}
/** 防具を持っている・錬成を直す（まとめて） */
export async function saveArmor(userId: string, rows: { armorId: string; augment: Augment }[]): Promise<void> {
  if (!rows.length) return
  const { error } = await supabase
    .from('owned_armor')
    .upsert(rows.map((r) => ({ user_id: userId, armor_id: r.armorId, augment: r.augment })), { onConflict: 'user_id,armor_id' })
  if (error) fail('防具を保存')
}
export async function deleteArmor(ids: string[]): Promise<void> {
  if (!ids.length) return
  const { error } = await supabase.from('owned_armor').delete().in('armor_id', ids)
  if (error) fail('防具を外')
}

export async function fetchWeaponMarks(): Promise<Set<string>> {
  const { data, error } = await supabase.from('owned_weapons').select('weapon_id')
  if (error) fail('武器を読み込み')
  return new Set((data as { weapon_id: string }[]).map((r) => r.weapon_id))
}
export async function setWeaponMark(userId: string, id: string, on: boolean): Promise<void> {
  const { error } = on
    ? await supabase.from('owned_weapons').upsert({ user_id: userId, weapon_id: id }, { onConflict: 'user_id,weapon_id' })
    : await supabase.from('owned_weapons').delete().eq('weapon_id', id)
  if (error) fail('武器を保存')
}

export async function fetchWishes(): Promise<Wish[]> {
  const { data, error } = await supabase.from('wishlist').select('id, target_kind, target_id, created_at').order('created_at', { ascending: false })
  if (error) fail('欲しいものを読み込み')
  return (data as { id: string; target_kind: WishKind; target_id: string; created_at: string }[]).map((r) => ({
    id: r.id,
    kind: r.target_kind,
    targetId: r.target_id,
    createdAt: r.created_at,
  }))
}
export async function insertWishes(items: { kind: WishKind; targetId: string }[]): Promise<Wish[]> {
  if (!items.length) return []
  const { data, error } = await supabase
    .from('wishlist')
    .insert(items.map((i) => ({ target_kind: i.kind, target_id: i.targetId })))
    .select('id, target_kind, target_id, created_at')
  if (error) fail('欲しいものを保存')
  return (data as { id: string; target_kind: WishKind; target_id: string; created_at: string }[]).map((r) => ({
    id: r.id,
    kind: r.target_kind,
    targetId: r.target_id,
    createdAt: r.created_at,
  }))
}
export async function deleteWish(id: string): Promise<void> {
  const { error } = await supabase.from('wishlist').delete().eq('id', id)
  if (error) fail('欲しいものを消')
}

export async function fetchChecked(): Promise<Set<string>> {
  const { data, error } = await supabase.from('wish_checked_items').select('item_key')
  if (error) fail('素材のチェックを読み込み')
  return new Set((data as { item_key: string }[]).map((r) => r.item_key))
}
export async function setChecked(userId: string, key: string, on: boolean): Promise<void> {
  const { error } = on
    ? await supabase.from('wish_checked_items').upsert({ user_id: userId, item_key: key }, { onConflict: 'user_id,item_key' })
    : await supabase.from('wish_checked_items').delete().eq('item_key', key)
  if (error) fail('素材のチェックを保存')
}
