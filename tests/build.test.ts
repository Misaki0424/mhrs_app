import { describe, expect, it } from 'vitest'
import decorations from '../src/data/generated/decorations.json'
import skills from '../src/data/generated/skills.json'
import type { Decoration, Skill } from '../src/data/types'
import { advise, fits, place, skillOptions, solve, sumSkills, type BuildInput, type SlotRef } from '../src/lib/build'

const decos = decorations as Decoration[]
const maxLevel = new Map((skills as Skill[]).map((s) => [s.id, s.maxLevel]))
const slots = (...lvs: number[]): SlotRef[] => lvs.map((lv, i) => ({ source: 'head', index: i, lv }))
const input = (over: Partial<BuildInput>): BuildInput => ({
  slots: [],
  base: new Map(),
  wants: [],
  decorations: decos,
  owned: new Map(),
  maxLevel,
  ...over,
})

describe('珠が入るか', () => {
  it('大きい順に比べる', () => {
    expect(fits([2, 1], [1, 2])).toBe(true)
    expect(fits([2, 2], [3, 1])).toBe(false)
    expect(fits([1, 1, 1], [4, 1])).toBe(false)
    expect(fits([], [])).toBe(true)
  })
  it('入る中で一番小さいスロットに入れる', () => {
    const r = place([{ id: 'a', slotLv: 1 }, { id: 'b', slotLv: 2 }], slots(4, 2, 1))
    expect(r.placements.map((p) => [p.decoId, p.slot.lv])).toEqual([['b', 2], ['a', 1]])
    expect(r.free.map((s) => s.lv)).toEqual([4])
  })
})

describe('1つのスキルの選び方', () => {
  const atk = decos.filter((d) => d.skillId === 's0') // 攻撃珠【２】Lv1、攻撃珠Ⅱ【４】Lv2
  it('むだな珠のない選び方だけ', () => {
    const o = skillOptions(atk, 2, null, 10)
    // Lv2：Ⅱ1つ（4）か、【２】2つ（4）。同じ重さなら珠が少ない方が先
    expect(o[0]).toMatchObject({ gain: 2, cost: 4, decos: [{ id: 'md58' }] })
    expect(o.some((x) => x.gain === 2 && x.decos.length === 2)).toBe(true)
    expect(o.some((x) => x.decos.length === 3)).toBe(false)
  })
  it('持っていない珠は使わない', () => {
    const o = skillOptions(atk, 3, new Map([['d0', 1]]), 10)
    expect(o[0]).toMatchObject({ gain: 1, decos: [{ id: 'd0' }] })
  })
})

describe('自動ではめる', () => {
  it('上のスキルを優先する', () => {
    // スロット 2 が1つ。弱点特効 と 超会心 を欲しい → 上の弱点特効だけ入る
    const r = solve(
      input({
        slots: slots(2),
        wants: [{ skillId: 's7', lv: 3 }, { skillId: 's6', lv: 3 }],
        owned: new Map([['d7', 5], ['d6', 5]]),
      }),
    )
    expect(r.placements.map((p) => p.decoId)).toEqual(['d7'])
    expect(r.wants.map((w) => w.got)).toEqual([1, 0])
    expect(r.complete).toBe(false)
  })

  it('装備のスキルの分は入れない・最大 Lv で止める', () => {
    const r = solve(
      input({
        slots: slots(2, 2, 2),
        base: new Map([['s7', 2]]),
        wants: [{ skillId: 's7', lv: 9 }],
        owned: new Map([['d7', 5]]),
      }),
    )
    expect(r.wants[0]).toMatchObject({ want: 3, base: 2, got: 3 })
    expect(r.placements).toHaveLength(1)
    expect(r.freeSlots).toHaveLength(2)
    expect(r.complete).toBe(true)
  })

  it('珠の選び方が2通りあっても届く', () => {
    // 攻撃 Lv2：【２】2つ（スロット2・2）か、Ⅱ1つ（スロット4）。スロット 4,2,2 なら 4 を残す方
    const r = solve(
      input({
        slots: slots(4, 2, 2),
        wants: [{ skillId: 's0', lv: 2 }],
        owned: new Map([['d0', 5], ['md58', 5]]),
      }),
    )
    // どちらもスロット Lv の合計は 4 なので、珠が少ない方（Ⅱを4に）を選ぶ
    expect(r.complete).toBe(true)
    expect(r.wants[0]!.got).toBe(2)
  })

  it('全部を満たす組み合わせを探す（上から欲張ると入らない場合）', () => {
    // スロット 4,2。攻撃 Lv2 と 弱点特効 Lv1。攻撃を【２】2つにすると弱点特効が入らない
    const r = solve(
      input({
        slots: slots(4, 2),
        wants: [{ skillId: 's0', lv: 2 }, { skillId: 's7', lv: 1 }],
        owned: new Map([['d0', 5], ['md58', 1], ['d7', 1]]),
      }),
    )
    expect(r.complete).toBe(true)
    expect(r.placements.map((p) => p.decoId).sort()).toEqual(['d7', 'md58'])
  })

  it('護石や武器のスロットも使う', () => {
    const r = solve(
      input({
        slots: [{ source: 'weapon', index: 0, lv: 1 }, { source: 'charm', index: 0, lv: 2 }],
        wants: [{ skillId: 's7', lv: 1 }],
        owned: new Map([['d7', 1]]),
      }),
    )
    expect(r.placements[0]!.slot.source).toBe('charm')
  })
})

describe('足りないものを調べる', () => {
  it('珠が足りない時は、あと何個か', () => {
    const inp = input({ slots: slots(2, 2), wants: [{ skillId: 's7', lv: 2 }], owned: new Map([['d7', 1]]) })
    const r = solve(inp)
    const a = advise(inp, r)
    expect(a.shortages).toEqual([{ skillId: 's7', missingLv: 1, reason: 'decos' }])
    expect(a.needDecos).toEqual([{ decoId: 'd7', more: 1 }])
  })
  it('スロットが足りない時', () => {
    const inp = input({ slots: slots(1), wants: [{ skillId: 's7', lv: 1 }], owned: new Map([['d7', 3]]) })
    const a = advise(inp, solve(inp))
    expect(a.shortages[0]!.reason).toBe('slots')
    expect(a.needDecos).toEqual([])
  })
  it('珠のないスキル', () => {
    const noDeco = (skills as Skill[]).find((s) => !s.decoIds.length)!
    const inp = input({ slots: slots(4), wants: [{ skillId: noDeco.id, lv: 1 }] })
    expect(advise(inp, solve(inp)).shortages[0]!.reason).toBe('none')
  })
})

it('スキルを足す', () => {
  expect([...sumSkills([[{ skillId: 's0', lv: 2 }], [{ skillId: 's0', lv: 1 }, { skillId: 's7', lv: 1 }]])]).toEqual([
    ['s0', 3],
    ['s7', 1],
  ])
})

it('たくさんのスキルとスロットでもすぐ終わる', () => {
  const owned = new Map(decos.map((d) => [d.id, 7]))
  const many = (skills as Skill[]).filter((s) => s.decoIds.length).slice(0, 12).map((s) => ({ skillId: s.id, lv: s.maxLevel }))
  const t = performance.now()
  const r = solve(input({ slots: slots(4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1, 4, 2, 1, 3, 2, 1), wants: many, owned }))
  expect(performance.now() - t).toBeLessThan(2000)
  expect(r.placements.length).toBeGreaterThan(0)
})
