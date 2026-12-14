import { describe, expect, it } from 'vitest'
import { charmProblems, decoCap, frequentSkills, sameCharm, slotLabel, sortSlots, type CharmInput } from '../src/lib/charm'

const max = new Map([
  ['s7', 2], // 弱点特効
  ['s3', 3],
])
const base: CharmInput = { skill1Id: 's7', skill1Lv: 2, skill2Id: null, skill2Lv: null, slots: [2, 1, 0], memo: '' }

describe('護石の入力', () => {
  it('スロットは大きい順。範囲外は直す', () => {
    expect(sortSlots([1, 2, 0])).toEqual([2, 1, 0])
    expect(sortSlots([9, -1])).toEqual([4, 0, 0])
    expect(slotLabel([0, 1, 2])).toBe('2-1-ー')
  })

  it('正しい護石はまちがいなし', () => {
    expect(charmProblems(base, max)).toEqual([])
    expect(charmProblems({ ...base, skill2Id: 's3', skill2Lv: 1 }, max)).toEqual([])
  })

  it('Lv の上限・護石に付かないスキル・同じスキル2つ・2つ目の Lv 忘れを見つける', () => {
    expect(charmProblems({ ...base, skill1Lv: 3 }, max)[0]).toContain('1〜2')
    expect(charmProblems({ ...base, skill1Id: 's999' }, max)[0]).toContain('付きません')
    expect(charmProblems({ ...base, skill2Id: 's7', skill2Lv: 1 }, max)[0]).toContain('同じスキル')
    expect(charmProblems({ ...base, skill2Id: 's3', skill2Lv: null }, max)[0]).toContain('1〜3')
    expect(charmProblems({ ...base, skill1Id: '' }, max)[0]).toContain('選んでください')
  })

  it('スキルの順番やスロットの並びがちがっても、同じ護石とわかる', () => {
    const a: CharmInput = { ...base, skill2Id: 's3', skill2Lv: 1 }
    const b: CharmInput = { ...base, skill1Id: 's3', skill1Lv: 1, skill2Id: 's7', skill2Lv: 2, slots: [0, 1, 2] }
    expect(sameCharm(a, b)).toBe(true)
    expect(sameCharm(a, { ...b, slots: [2, 2, 0] })).toBe(false)
  })

  it('よく使うスキルは多い順', () => {
    const list: CharmInput[] = [base, { ...base, skill2Id: 's3', skill2Lv: 1 }, { ...base, skill1Id: 's3', skill1Lv: 1 }]
    expect(frequentSkills(list)).toEqual(['s7', 's3'])
  })

  it('珠の上限の目安', () => {
    expect(decoCap(7, 1)).toBe(7)
    expect(decoCap(7, 2)).toBe(4)
    expect(decoCap(3, 3)).toBe(1)
  })
})

import skillsJson from '../src/data/generated/skills.json'
import alchemyJson from '../src/data/generated/alchemy.json'
import indexJson from '../src/data/generated/search-index.json'
import { charmSkillOptions, filterSkillOptions } from '../src/lib/charm-skills'
import type { SearchRow, Skill, SkillAlchemy } from '../src/data/types'

describe('護石のスキルの候補', () => {
  const options = charmSkillOptions(skillsJson as Skill[], alchemyJson as SkillAlchemy[], indexJson as SearchRow[])
  it('護石に付くスキルだけ。最大Lv はスキルの最大Lv を超えない', () => {
    expect(options.length).toBeGreaterThan(100)
    expect(options.find((o) => o.name === '風雷合一')).toBeUndefined()
    const skillMax = new Map((skillsJson as Skill[]).map((s) => [s.id, s.maxLevel]))
    for (const o of options) expect(o.maxLevel).toBeLessThanOrEqual(skillMax.get(o.id)!)
  })
  it('頭の文字・ひらがな・読み仮名でしぼれる', () => {
    expect(filterSkillOptions(options, 'じゃく')[0]!.name).toBe('弱点特効')
    expect(filterSkillOptions(options, 'ふるちゃ')[0]!.name).toBe('フルチャージ')
    expect(filterSkillOptions(options, '')).toEqual([])
  })
})
