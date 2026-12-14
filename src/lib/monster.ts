// モンスターの対策：肉質・状態異常の耐性・報酬から「何が効くか」をまとめる。
import type { ConditionKey, Hitzone, Monster, Rank } from '../data/types'

export const ELEMENTS = ['fire', 'water', 'thunder', 'ice', 'dragon'] as const
export type Element = (typeof ELEMENTS)[number]
export const ELEMENT_NAME: Record<Element, string> = { fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍' }
export type PhysicalKind = 'slash' | 'impact' | 'shot'
export const PHYSICAL_NAME: Record<PhysicalKind, string> = { slash: '斬撃', impact: '打撃', shot: '弾' }

/** ふだんの状態（phase 0）の肉質。なければ全部 */
export function baseHitzones(m: Monster): Hitzone[] {
  const base = m.hitzones.filter((h) => h.phase === 0)
  return base.length ? base : m.hitzones
}

/** 肉質の値 → ★の数（0〜3） */
export function elementStars(value: number): number {
  if (value >= 25) return 3
  if (value >= 20) return 2
  if (value >= 15) return 1
  return 0
}

export interface ElementRank {
  element: Element
  /** いちばん通る部位の値 */
  value: number
  part: string
  stars: number
}

/** 効く属性：いちばん通る部位の値で、よく効く順 */
export function elementRanking(m: Monster): ElementRank[] {
  const zones = baseHitzones(m)
  if (!zones.length) return []
  return ELEMENTS.map((element) => {
    const best = zones.reduce((a, b) => (b[element] > a[element] ? b : a))
    return { element, value: best[element], part: best.part, stars: elementStars(best[element]) }
  }).sort((a, b) => b.value - a.value)
}

export interface PartRank {
  part: string
  value: number
  /** 怒りなどで肉質が変わる時の値（ふだんと違うものだけ） */
  changed: number[]
}

/** 狙う部位：その攻撃がよく通る部位トップ n */
export function weakParts(m: Monster, kind: PhysicalKind, n = 2): PartRank[] {
  const zones = baseHitzones(m)
  return [...zones]
    .sort((a, b) => b[kind] - a[kind])
    .slice(0, n)
    .map((z) => ({
      part: z.part,
      value: z[kind],
      changed: [...new Set(m.hitzones.filter((h) => h.part === z.part && h.phase !== z.phase && h[kind] !== z[kind]).map((h) => h[kind]))],
    }))
}

export const AILMENTS: ConditionKey[] = ['poison', 'paralyze', 'sleep', 'blast', 'stun', 'stamina']
export type Ease = 'easy' | 'normal' | 'hard'
export const EASE_LABEL: Record<Ease, string> = { easy: '効きやすい', normal: 'ふつう', hard: '効きにくい' }

export interface AilmentRank {
  key: ConditionKey
  base: number
  add: number
  max: number
  /** 大型モンスター全体の中で、これより効きやすいモンスターの割合（0 = いちばん効きやすい） */
  percentile: number
  ease: Ease
}

/**
 * 効く状態異常：ほかの大型モンスターと比べて効きやすい順。
 * 状態異常ごとに数字の大きさがちがう（爆破はどれも小さい など）ので、数字そのものではなく順位で比べる。
 * 下から3分の1なら「効きやすい」、上から3分の1なら「効きにくい」
 */
export function ailmentRanking(m: Monster, allLarge: Monster[]): AilmentRank[] {
  return AILMENTS.flatMap((key) => {
    const c = m.conditions[key]
    if (!c) return []
    const all = allLarge.map((x) => x.conditions[key]?.base).filter((v): v is number => v !== undefined)
    const percentile = all.length ? all.filter((v) => v < c.base).length / all.length : 0.5
    const ease: Ease = percentile < 1 / 3 ? 'easy' : percentile >= 2 / 3 ? 'hard' : 'normal'
    return [{ key, base: c.base, add: c.add, max: c.max, percentile, ease }]
  }).sort((a, b) => a.percentile - b.percentile)
}

/** 報酬の表がいちばん新しいランク（マスター → 上位 → 下位） */
export function latestRank(m: Monster): Rank | null {
  return (['master', 'high', 'low'] as Rank[]).find((r) => m.rewards[r]?.length) ?? null
}

/** 壊せる部位と、尻尾などを切れるか（報酬の表の名前から） */
export function breakables(m: Monster): { parts: string[]; severable: boolean } {
  const labels = (['master', 'high', 'low'] as Rank[]).flatMap((r) => (m.rewards[r] ?? []).map((t) => t.label))
  const parts = [...new Set(labels.filter((l) => l.startsWith('部位破壊：')).map((l) => l.slice('部位破壊：'.length)))]
  return { parts, severable: labels.some((l) => l.includes('切断')) }
}
