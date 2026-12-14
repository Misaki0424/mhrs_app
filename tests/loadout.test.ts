import { describe, expect, it } from 'vitest'
import type { ArmorPiece, Weapon } from '../src/data/types'
import type { Charm } from '../src/lib/charm'
import { collectSlots, draftProblems, emptyDraft, equipmentSkills, moveWant, sameDraft, suggestName } from '../src/lib/loadout'

const piece = (part: ArmorPiece['part'], slots: number[], skills: ArmorPiece['skills'] = []): ArmorPiece => ({
  id: `${part}-1`, part, name: part, rare: 10, def: 100, res: [0, 0, 0, 0, 0], slots, skills, materials: [],
})
const charm: Charm = { id: 'c1', skill1Id: 's7', skill1Lv: 2, skill2Id: 's0', skill2Lv: 1, slots: [2, 1, 0], memo: '', createdAt: '' }

describe('装備セット', () => {
  it('スロットを武器→防具→護石の順に集める（0 は入れない）', () => {
    const w = { slots: [3] } as Weapon
    const s = collectSlots(w, { head: piece('head', [4, 1]), leg: piece('leg', []) }, charm)
    expect(s.map((x) => `${x.source}${x.index}:${x.lv}`)).toEqual(['weapon0:3', 'head0:4', 'head1:1', 'charm0:2', 'charm1:1'])
  })
  it('装備と護石のスキル', () => {
    const lists = equipmentSkills({ head: piece('head', [], [{ skillId: 's7', lv: 1 }]) }, charm)
    expect(lists.flat()).toEqual([{ skillId: 's7', lv: 1 }, { skillId: 's7', lv: 2 }, { skillId: 's0', lv: 1 }])
  })
  it('名前がないと保存できない・長すぎもだめ', () => {
    expect(draftProblems(emptyDraft())).toHaveLength(1)
    expect(draftProblems({ ...emptyDraft(), name: 'あ'.repeat(41) })).toHaveLength(1)
    expect(draftProblems({ ...emptyDraft(), name: 'レウス用' })).toEqual([])
  })
  it('名前の案', () => {
    expect(suggestName(['リオレウス'])).toBe('リオレウス用')
    expect(suggestName([])).toBe('')
  })
  it('欲しいスキルの並べ替え', () => {
    const w = [{ skillId: 'a', lv: 1 }, { skillId: 'b', lv: 1 }]
    expect(moveWant(w, 1, -1).map((x) => x.skillId)).toEqual(['b', 'a'])
    expect(moveWant(w, 0, -1)).toBe(w)
  })
  it('変更があるか（モンスターの順番は気にしない）', () => {
    const a = { ...emptyDraft(['001_00', '002_00']), name: 'x' }
    expect(sameDraft(a, { ...a, name: ' x ', monsterIds: ['002_00', '001_00'] })).toBe(true)
    expect(sameDraft(a, { ...a, armor: { ...a.armor, head: 'head-1' } })).toBe(false)
  })
})
