// 護石に付くスキルの候補（錬金の表にあるものだけ）と、その最大Lv
import type { SearchRow, Skill, SkillAlchemy } from '../data/types'
import { normalizeQuery } from './search'

export interface CharmSkillOption {
  id: string
  name: string
  /** 護石に付く最大Lv */
  maxLevel: number
  /** 比べる用（normalizeQuery 済み） */
  key: string
  reading: string
}

/** 護石にそのスキルが付くときの最大Lv（錬金のどれかで出る、いちばん高いLv） */
export function charmMaxLevel(a: SkillAlchemy): number {
  let max = 0
  for (const p of a.patterns)
    for (const rates of [p.skill1, p.skill2])
      rates.forEach((r, i) => {
        if (r > 0) max = Math.max(max, i + 1)
      })
  return max
}

export function charmSkillOptions(skills: Skill[], alchemy: SkillAlchemy[], index: SearchRow[]): CharmSkillOption[] {
  const byId = new Map(skills.map((s) => [s.id, s]))
  const reading = new Map(index.filter((r) => r[0] === 'skill').map((r) => [r[1], r[3]]))
  return alchemy
    .flatMap((a) => {
      const s = byId.get(a.skillId)
      const maxLevel = Math.min(charmMaxLevel(a), s?.maxLevel ?? 0)
      return s && maxLevel > 0
        ? [{ id: s.id, name: s.name, maxLevel, key: normalizeQuery(s.name), reading: normalizeQuery(reading.get(s.id) ?? '') }]
        : []
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ja'))
}

/** 打った言葉で候補をしぼる（頭が合うものが先） */
export function filterSkillOptions(options: CharmSkillOption[], query: string, limit = 12): CharmSkillOption[] {
  const q = normalizeQuery(query)
  if (!q) return []
  const score = (o: CharmSkillOption) =>
    o.key.startsWith(q) ? 0 : o.reading.startsWith(q) ? 1 : o.key.includes(q) ? 2 : o.reading.includes(q) ? 3 : -1
  return options
    .map((o) => ({ o, s: score(o) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.o.name.length - b.o.name.length)
    .slice(0, limit)
    .map((x) => x.o)
}

/** すべてのスキルの候補（装備をくむ・傀異錬成で使う）。maxLevel はスキルの最大 Lv */
export function allSkillOptions(skills: Skill[], index: SearchRow[]): CharmSkillOption[] {
  const reading = new Map(index.filter((r) => r[0] === 'skill').map((r) => [r[1], r[3]]))
  return skills
    .filter((s) => s.maxLevel > 0)
    .map((s) => ({ id: s.id, name: s.name, maxLevel: s.maxLevel, key: normalizeQuery(s.name), reading: normalizeQuery(reading.get(s.id) ?? '') }))
}
