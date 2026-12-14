// 素材の「どこで手に入るか」と「何に使うか」を、ゲームデータ全体から探す。
import type { ArmorSeries, Decoration, GatheringMap, Item, Material, Monster, Quest, Rank, Weapon } from '../data/types'

export interface MonsterSource {
  monsterId: string
  monsterName: string
  rank: Rank
  label: string
  prob: number
}
export interface AnomalySource {
  monsterId: string
  monsterName: string
  lvMin: number
  lvMax: number
  special: boolean
  label: string
  prob: number
}
export interface GatheringSource {
  mapId: number
  mapName: string
  rank: Rank
  /** そのマップで採れる採取ポイントの数 */
  points: number
}
export interface QuestSource {
  questNo: number
  questName: string
  label: string
  prob: number
}

export function monsterSources(itemId: string, monsters: Monster[]): MonsterSource[] {
  const out: MonsterSource[] = []
  for (const m of monsters)
    for (const rank of ['low', 'high', 'master'] as Rank[])
      for (const t of m.rewards[rank] ?? [])
        for (const e of t.entries)
          if (e.itemId === itemId) out.push({ monsterId: m.id, monsterName: m.name, rank, label: t.label, prob: e.prob })
  return out.sort((a, b) => b.prob - a.prob)
}

export function anomalySources(itemId: string, monsters: Monster[]): AnomalySource[] {
  const out: AnomalySource[] = []
  for (const m of monsters)
    for (const a of m.anomaly) {
      const base = { monsterId: m.id, monsterName: m.name, lvMin: a.lvMin, lvMax: a.lvMax, special: a.special }
      if (a.carve?.itemId === itemId) out.push({ ...base, label: '剥ぎ取り・部位破壊', prob: a.carve.prob })
      for (const t of a.tables) for (const e of t.entries) if (e.itemId === itemId) out.push({ ...base, label: t.label, prob: e.prob })
    }
  return out.filter((s) => s.lvMax > 0 || s.special).sort((a, b) => a.lvMin - b.lvMin || b.prob - a.prob)
}

export function gatheringSources(itemId: string, maps: GatheringMap[]): GatheringSource[] {
  const out: GatheringSource[] = []
  for (const g of maps)
    for (const rank of ['low', 'high', 'master'] as Rank[]) {
      const points = g.points.filter((p) => p.loot[rank]?.some((e) => e.itemId === itemId)).reduce((n, p) => n + p.count, 0)
      if (points) out.push({ mapId: g.mapId, mapName: g.name, rank, points })
    }
  return out
}

export function questSources(itemId: string, quests: Quest[]): QuestSource[] {
  const out: QuestSource[] = []
  for (const q of quests)
    for (const t of q.rewards)
      for (const e of t.entries) if (e.itemId === itemId) out.push({ questNo: q.no, questName: q.name, label: t.label, prob: e.prob })
  return out.sort((a, b) => b.prob - a.prob)
}

export interface ItemUse {
  kind: 'deco' | 'armor' | 'weapon'
  id: string
  name: string
  num: number
  /** 「鉱石MR素材」のような種類で使われる時、その種類の名前 */
  category?: string
}

/** 何に使うか：珠・防具・武器（作る・強化）の素材。「○○素材 何pt」のような種類の指定でも使える */
export function itemUses(item: Item, data: { decorations: Decoration[]; armor: ArmorSeries[]; weapons: Weapon[] }): ItemUse[] {
  const hit = (ms: Material[]) => {
    for (const m of ms) {
      if (m.itemId === item.id) return { num: m.num }
      if (m.category && item.categories.includes(m.category)) return { num: m.num, category: m.category }
    }
    return null
  }
  const out: ItemUse[] = []
  for (const d of data.decorations) {
    const h = hit(d.materials)
    if (h) out.push({ kind: 'deco', id: d.id, name: d.name, ...h })
  }
  for (const s of data.armor)
    for (const p of s.pieces) {
      const h = hit(p.materials)
      if (h) out.push({ kind: 'armor', id: p.id, name: p.name, ...h })
    }
  for (const w of data.weapons) {
    const h = hit(w.craft) ?? hit(w.upgrade)
    if (h) out.push({ kind: 'weapon', id: w.id, name: w.name, ...h })
  }
  return out
}
