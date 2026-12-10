// 読み取りで探す名前の一覧を、ゲームデータから作る。
import skillsJson from '../../data/generated/skills.json'
import decosJson from '../../data/generated/decorations.json'
import alchemyJson from '../../data/generated/alchemy.json'
import itemsJson from '../../data/generated/items.json'
import type { Decoration, Item, Skill, SkillAlchemy } from '../../data/types'
import { vocab } from './text'

const skills = skillsJson as Skill[]
const decos = decosJson as Decoration[]
const alchemy = alchemyJson as SkillAlchemy[]
const items = itemsJson as Item[]

/** 護石にそのスキルが付くときの最大Lv（錬金のどれかで出る、いちばん高いLv） */
export function charmMaxLevel(a: SkillAlchemy): number {
  let max = 0
  for (const p of a.patterns) {
    for (const rates of [p.skill1, p.skill2]) {
      rates.forEach((r, i) => {
        if (r > 0) max = Math.max(max, i + 1)
      })
    }
  }
  return max
}

/** 護石に付くスキルだけ（錬金の表にないスキルは候補に入れない） */
export function charmSkillVocab() {
  const byId = new Map(skills.map((s) => [s.id, s]))
  return vocab(
    alchemy.flatMap((a) => {
      const s = byId.get(a.skillId)
      const maxLevel = charmMaxLevel(a)
      return s && maxLevel > 0 ? [{ label: s.name, value: { id: s.id, maxLevel } }] : []
    }),
  )
}

/** 珠。比べるときは名前の後ろの【2】を外す（OCR が括弧を落としやすいので） */
export function decoVocab() {
  return vocab(decos.map((d) => ({ label: d.name, key: d.name.replace(/【.*?】/g, ''), value: { id: d.id } })))
}

export type NameKind = 'skill' | 'deco' | 'item'
export const NAME_KIND_LABEL: Record<NameKind, string> = { skill: 'スキル', deco: '珠', item: 'アイテム' }

/** 名前で探す：スキル・珠・アイテム */
export function nameVocab() {
  return vocab<{ kind: NameKind; id: string }>([
    ...skills.map((s) => ({ label: s.name, value: { kind: 'skill' as const, id: s.id } })),
    ...decos.map((d) => ({ label: d.name, key: d.name.replace(/【.*?】/g, ''), value: { kind: 'deco' as const, id: d.id } })),
    ...items.map((i) => ({ label: i.name, value: { kind: 'item' as const, id: i.id } })),
  ])
}
