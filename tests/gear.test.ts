import { describe, expect, it } from 'vitest'
import weaponsJson from '../src/data/generated/weapons.json'
import type { ArmorPiece, Weapon } from '../src/data/types'
import { applyAugment, cleanAugment, isEmptyAugment, neededMaterials, ownedWeaponIds, weaponPath, weaponsForMonster, weaponTree } from '../src/lib/gear'

const piece: ArmorPiece = {
  id: 'head-1', part: 'head', name: 'テスト', rare: 10, def: 100, res: [0, 0, 0, 0, 0], slots: [2, 1],
  skills: [{ skillId: 's7', lv: 1 }, { skillId: 's0', lv: 2 }], materials: [],
}
const W = (id: string, from: string | null, craft = false): Weapon =>
  ({ id, type: 'LongSword', name: id, rare: 1, atk: 100, crit: 0, def: 0, elements: [], slots: [], rampageSlots: [], rampageSkillIds: [],
     sharpness: null, handicraft: null, craft: craft ? [{ itemId: `i-${id}c`, num: 1 }] : [], upgradeFrom: from, upgrade: [{ itemId: `i-${id}u`, num: 1 }] }) as Weapon

describe('傀異錬成', () => {
  it('スロット・スキル・防御力を入れる', () => {
    const p = applyAugment(piece, { slots: [3, 2, 1], skills: [{ skillId: 's7', lv: -1 }, { skillId: 's5', lv: 1 }], def: 10 })
    expect(p.slots).toEqual([3, 2, 1])
    expect(p.skills).toEqual([{ skillId: 's0', lv: 2 }, { skillId: 's5', lv: 1 }])
    expect(p.def).toBe(110)
  })
  it('空なら元のまま', () => {
    expect(applyAugment(piece, {})).toBe(piece)
    expect(isEmptyAugment({ skills: [] })).toBe(true)
  })
  it('整える：元と同じスロットは書かない・0 の Lv は消す・範囲に収める', () => {
    expect(cleanAugment({ slots: [1, 2, 0], skills: [{ skillId: 's0', lv: 0 }], def: 0 }, piece)).toEqual({})
    expect(cleanAugment({ slots: [9, 1], skills: [{ skillId: 's0', lv: 9 }], def: 999 }, piece)).toEqual({ slots: [4, 1], skills: [{ skillId: 's0', lv: 7 }], def: 200 })
  })
})

describe('武器の強化の流れ', () => {
  const list = [W('a', null, true), W('b', 'a'), W('c', 'b', true), W('d', 'c'), W('x', 'a')]
  const byId = new Map(list.map((w) => [w.id, w]))
  it('ここまで持ってる → 強化前も持っている', () => {
    expect([...ownedWeaponIds(['c'], byId)].sort()).toEqual(['a', 'b', 'c'])
  })
  it('並べる', () => {
    expect(weaponTree(list).map((r) => `${r.weapon.id}${r.depth}`)).toEqual(['a0', 'b1', 'c2', 'd3', 'x1'])
  })
  it('持っている武器から強化する', () => {
    expect(weaponPath('d', new Set(['a', 'b']), byId).map((s) => `${s.how}:${s.weapon.id}`)).toEqual(['upgrade:c', 'upgrade:d'])
  })
  it('持っていなければ、一番近い生産できる武器から', () => {
    expect(weaponPath('d', new Set(), byId).map((s) => `${s.how}:${s.weapon.id}`)).toEqual(['craft:c', 'upgrade:d'])
    expect(weaponPath('b', new Set(), byId).map((s) => `${s.how}:${s.weapon.id}`)).toEqual(['craft:a', 'upgrade:b'])
  })
  it('持っている武器は空', () => {
    expect(weaponPath('a', new Set(['a']), byId)).toEqual([])
  })
  it('本物のデータでも道すじが作れる', () => {
    const all = weaponsJson as Weapon[]
    const m = new Map(all.map((w) => [w.id, w]))
    const top = all.filter((w) => w.rare === 10 && w.upgradeFrom)
    for (const t of top.slice(0, 50)) {
      const steps = weaponPath(t.id, new Set(), m)
      expect(steps.at(-1)!.weapon.id).toBe(t.id)
      expect(steps[0]!.how).toBe('craft')
    }
  })
})

it('素材を足し合わせる', () => {
  const r = neededMaterials([
    { name: 'A', materials: [{ itemId: 'i1', num: 2 }, { category: '骨MR素材', num: 30 }] },
    { name: 'B', materials: [{ itemId: 'i1', num: 3 }] },
  ])
  expect(r).toEqual([
    { key: 'c:骨MR素材', itemId: null, category: '骨MR素材', num: 30, for: ['A'] },
    { key: 'i1', itemId: 'i1', category: null, num: 5, for: ['A', 'B'] },
  ])
})

it('モンスターに効く属性の手持ちの武器', () => {
  const mk = (id: string, type: string, val: number) => ({ ...W(id, null), elements: [{ type, val }] }) as Weapon
  const r = weaponsForMonster(
    [mk('a', 'Fire', 30), mk('b', 'Ice', 40), mk('c', 'Dragon', 50), mk('d', 'Ice', 20)],
    [{ element: 'ice', stars: 3 }, { element: 'fire', stars: 1 }, { element: 'dragon', stars: 0 }],
  )
  expect(r.map((x) => x.weapon.id)).toEqual(['b', 'd', 'a'])
})
