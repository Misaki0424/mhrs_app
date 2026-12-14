// 防具・武器の手持ちと、欲しいもの（画面とテストで同じものを使う）
import type { ArmorPiece, Decoration, Material, Weapon } from '../data/types'

// ---------------------------------------------------------------- 傀異錬成
export interface Augment {
  /** 錬成後のスロット（変わっていなければ書かない） */
  slots?: number[]
  /** 増えた・減った Lv */
  skills?: { skillId: string; lv: number }[]
  /** 増えた防御力 */
  def?: number
}

export function isEmptyAugment(a: Augment | null | undefined): boolean {
  return !a || (!a.slots && !a.skills?.length && !a.def)
}

/** 錬成の中身を整える（範囲外の値を直し、意味のない項目を消す） */
export function cleanAugment(a: Augment, base: ArmorPiece): Augment {
  const out: Augment = {}
  if (a.slots) {
    const s = a.slots.map((n) => Math.max(0, Math.min(4, Math.trunc(n) || 0))).filter((n) => n > 0).sort((x, y) => y - x).slice(0, 3)
    const orig = [...base.slots].filter((n) => n > 0).sort((x, y) => y - x)
    if (JSON.stringify(s) !== JSON.stringify(orig)) out.slots = s
  }
  const skills = new Map<string, number>()
  for (const s of a.skills ?? []) skills.set(s.skillId, (skills.get(s.skillId) ?? 0) + Math.max(-7, Math.min(7, Math.trunc(s.lv) || 0)))
  const list = [...skills].filter(([, lv]) => lv !== 0).map(([skillId, lv]) => ({ skillId, lv }))
  if (list.length) out.skills = list.slice(0, 8)
  const def = Math.max(-200, Math.min(200, Math.trunc(a.def ?? 0) || 0))
  if (def) out.def = def
  return out
}

/** 錬成を入れた防具（スロット・スキル・防御力） */
export function applyAugment(piece: ArmorPiece, a: Augment | null | undefined): ArmorPiece {
  if (isEmptyAugment(a)) return piece
  const skills = new Map(piece.skills.map((s) => [s.skillId, s.lv]))
  for (const s of a!.skills ?? []) skills.set(s.skillId, (skills.get(s.skillId) ?? 0) + s.lv)
  return {
    ...piece,
    slots: a!.slots ? [...a!.slots] : piece.slots,
    skills: [...skills].filter(([, lv]) => lv > 0).map(([skillId, lv]) => ({ skillId, lv })),
    def: piece.def + (a!.def ?? 0),
  }
}

// ---------------------------------------------------------------- 武器の強化の流れ
/** 「ここまで持ってる」にした武器と、その強化前の武器を全部 */
export function ownedWeaponIds(marked: Iterable<string>, byId: ReadonlyMap<string, Weapon>): Set<string> {
  const out = new Set<string>()
  for (const id of marked) {
    let cur: string | null = id
    while (cur && !out.has(cur)) {
      out.add(cur)
      cur = byId.get(cur)?.upgradeFrom ?? null
    }
  }
  return out
}

/** 強化の流れの順に並べる（強化元のすぐ下に強化先）。depth は何段目か */
export function weaponTree(list: Weapon[]): { weapon: Weapon; depth: number }[] {
  const ids = new Set(list.map((w) => w.id))
  const children = new Map<string, Weapon[]>()
  const roots: Weapon[] = []
  for (const w of list) {
    if (w.upgradeFrom && ids.has(w.upgradeFrom)) {
      const c = children.get(w.upgradeFrom) ?? []
      c.push(w)
      children.set(w.upgradeFrom, c)
    } else roots.push(w)
  }
  const order = (a: Weapon, b: Weapon) => a.rare - b.rare || a.atk - b.atk || a.id.localeCompare(b.id)
  const out: { weapon: Weapon; depth: number }[] = []
  const walk = (w: Weapon, depth: number) => {
    out.push({ weapon: w, depth })
    for (const c of (children.get(w.id) ?? []).sort(order)) walk(c, depth + 1)
  }
  for (const r of roots.sort(order)) walk(r, 0)
  return out
}

export interface WeaponStep {
  weapon: Weapon
  /** 生産するか、強化するか */
  how: 'craft' | 'upgrade'
  materials: Material[]
}

/**
 * 欲しい武器までの道すじ
 * - 強化前に持っている武器があれば、そこから強化
 * - なければ、一番近い「生産できる」武器を作ってから強化
 * 持っている武器なら空
 */
export function weaponPath(targetId: string, owned: ReadonlySet<string>, byId: ReadonlyMap<string, Weapon>): WeaponStep[] {
  if (owned.has(targetId)) return []
  const chain: Weapon[] = []
  let cur: Weapon | undefined = byId.get(targetId)
  while (cur && !owned.has(cur.id)) {
    chain.push(cur)
    cur = cur.upgradeFrom ? byId.get(cur.upgradeFrom) : undefined
  }
  // chain は 欲しい武器 → 強化元… の順
  let start = chain.length - 1
  if (!cur) {
    // 持っている武器がない：欲しい武器に一番近い「生産できる」武器から
    const craftable = chain.findIndex((w) => w.craft.length > 0)
    start = craftable >= 0 ? craftable : chain.length - 1
  }
  const steps: WeaponStep[] = []
  for (let i = start; i >= 0; i--) {
    const w = chain[i]!
    const craft = i === start && !cur
    steps.push({ weapon: w, how: craft ? 'craft' : 'upgrade', materials: craft ? w.craft : w.upgrade })
  }
  return steps
}

// ---------------------------------------------------------------- 欲しいもの
export type WishKind = 'armor' | 'weapon' | 'deco'
export interface Wish {
  id: string
  kind: WishKind
  targetId: string
  createdAt: string
}

/** 素材を区別するキー：アイテムは ID、種類の指定は「c:骨MR素材」 */
export const materialKey = (m: Material): string => m.itemId ?? `c:${m.category ?? ''}`

export interface NeededMaterial {
  key: string
  itemId: string | null
  category: string | null
  num: number
  /** どの欲しいもののためか（名前） */
  for: string[]
}

/** 欲しいもの全部の素材を足し合わせる（多い順） */
export function neededMaterials(entries: { name: string; materials: Material[] }[]): NeededMaterial[] {
  const map = new Map<string, NeededMaterial>()
  for (const e of entries)
    for (const m of e.materials) {
      const key = materialKey(m)
      const cur = map.get(key) ?? { key, itemId: m.itemId ?? null, category: m.itemId ? null : m.category ?? null, num: 0, for: [] }
      cur.num += m.num
      if (!cur.for.includes(e.name)) cur.for.push(e.name)
      map.set(key, cur)
    }
  return [...map.values()].sort((a, b) => b.num - a.num || a.key.localeCompare(b.key))
}

/** 欲しいもの1つの名前と素材（持っている武器からの道すじも入れる） */
export function wishMaterials(
  w: Wish,
  data: {
    armor: ReadonlyMap<string, ArmorPiece>
    weapons: ReadonlyMap<string, Weapon>
    decorations: ReadonlyMap<string, Decoration>
    ownedWeapons: ReadonlySet<string>
  },
): { name: string; materials: Material[]; steps: WeaponStep[] } | null {
  if (w.kind === 'armor') {
    const p = data.armor.get(w.targetId)
    return p ? { name: p.name, materials: p.materials, steps: [] } : null
  }
  if (w.kind === 'deco') {
    const d = data.decorations.get(w.targetId)
    return d ? { name: d.name, materials: d.materials, steps: [] } : null
  }
  const wp = data.weapons.get(w.targetId)
  if (!wp) return null
  const steps = weaponPath(w.targetId, data.ownedWeapons, data.weapons)
  return { name: wp.name, materials: steps.flatMap((s) => s.materials), steps }
}

// ---------------------------------------------------------------- モンスターに持っていく武器
export interface WeaponPick {
  weapon: Weapon
  element: string
  val: number
  stars: number
}
/**
 * 手持ちの武器のうち、そのモンスターに効く属性のもの（★が多い順 → 属性値が高い順）
 * ranking は効く属性（elementRanking の結果。element は fire などの小文字）
 */
export function weaponsForMonster(owned: Weapon[], ranking: { element: string; stars: number }[], limit = 6): WeaponPick[] {
  const stars = new Map(ranking.filter((r) => r.stars > 0).map((r) => [r.element, r.stars]))
  const out: WeaponPick[] = []
  for (const w of owned)
    for (const e of w.elements) {
      const s = stars.get(e.type.toLowerCase())
      if (s) out.push({ weapon: w, element: e.type, val: e.val, stars: s })
    }
  return out.sort((a, b) => b.stars - a.stars || b.val - a.val).slice(0, limit)
}
