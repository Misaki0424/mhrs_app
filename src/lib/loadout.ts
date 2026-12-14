// 装備セット：何を着て、どのスキルが欲しいか（はめた珠は持たず、手持ちから毎回計算する）
import { ARMOR_PARTS, type ArmorPart, type ArmorPiece, type Weapon } from '../data/types'
import type { Charm } from './charm'
import type { SlotRef, Want } from './build'

export interface LoadoutDraft {
  /** 保存したセットなら、その ID */
  id: string | null
  name: string
  weaponId: string | null
  armor: Record<ArmorPart, string | null>
  charmId: string | null
  wants: Want[]
  monsterIds: string[]
}

export interface Loadout extends LoadoutDraft {
  id: string
  updatedAt: string
}

export const emptyArmor = (): Record<ArmorPart, string | null> => ({ head: null, chest: null, arm: null, waist: null, leg: null })

export function emptyDraft(monsterIds: string[] = []): LoadoutDraft {
  return { id: null, name: '', weaponId: null, armor: emptyArmor(), charmId: null, wants: [], monsterIds }
}

export const MAX_WANTS = 20
export const MAX_MONSTERS = 10
export const MAX_NAME = 40

/** 保存できるか（できない理由）。なければ空 */
export function draftProblems(d: LoadoutDraft): string[] {
  const out: string[] = []
  const name = d.name.trim()
  if (!name) out.push('セットの名前を入れてください')
  else if (name.length > MAX_NAME) out.push(`名前は${MAX_NAME}文字までです`)
  if (d.wants.length > MAX_WANTS) out.push(`欲しいスキルは${MAX_WANTS}個までです`)
  if (d.monsterIds.length > MAX_MONSTERS) out.push(`モンスターは${MAX_MONSTERS}体までです`)
  return out
}

/** 名前が空の時の案（例「リオレウス用」） */
export function suggestName(monsterNames: string[]): string {
  return monsterNames.length ? `${monsterNames[0]}用` : ''
}

/** 装備と護石のスロットを全部並べる */
export function collectSlots(
  weapon: Weapon | null,
  armor: Partial<Record<ArmorPart, ArmorPiece | null>>,
  charm: Charm | null,
): SlotRef[] {
  const out: SlotRef[] = []
  weapon?.slots.forEach((lv, index) => lv > 0 && out.push({ source: 'weapon', index, lv }))
  for (const part of ARMOR_PARTS) armor[part]?.slots.forEach((lv, index) => lv > 0 && out.push({ source: part, index, lv }))
  charm?.slots.forEach((lv, index) => lv > 0 && out.push({ source: 'charm', index, lv }))
  return out
}

/** 装備と護石だけでのスキル */
export function equipmentSkills(
  armor: Partial<Record<ArmorPart, ArmorPiece | null>>,
  charm: Charm | null,
): { skillId: string; lv: number }[][] {
  const lists: { skillId: string; lv: number }[][] = ARMOR_PARTS.map((p) => armor[p]?.skills ?? [])
  if (charm) {
    lists.push([{ skillId: charm.skill1Id, lv: charm.skill1Lv }])
    if (charm.skill2Id && charm.skill2Lv) lists.push([{ skillId: charm.skill2Id, lv: charm.skill2Lv }])
  }
  return lists
}

/** 欲しいスキルの並べ替え（上へ・下へ） */
export function moveWant(wants: Want[], index: number, delta: -1 | 1): Want[] {
  const to = index + delta
  if (to < 0 || to >= wants.length) return wants
  const next = [...wants]
  ;[next[index], next[to]] = [next[to]!, next[index]!]
  return next
}

/** 保存しているものと違うか（「保存していない変更があります」） */
export function sameDraft(a: LoadoutDraft, b: LoadoutDraft): boolean {
  const key = (d: LoadoutDraft) =>
    JSON.stringify([d.id, d.name.trim(), d.weaponId, ARMOR_PARTS.map((p) => d.armor[p]), d.charmId, d.wants, [...d.monsterIds].sort()])
  return key(a) === key(b)
}
