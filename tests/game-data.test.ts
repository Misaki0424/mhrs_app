// 作ったゲームデータ（src/data/generated）が、MHRice のサイトで確かめた値と合っているか。
// 変換のしかたを変えたときに、ずれに気づけるようにする。
import { describe, expect, it } from 'vitest'
import monsters from '../src/data/generated/monsters.json'
import items from '../src/data/generated/items.json'
import skills from '../src/data/generated/skills.json'
import decorations from '../src/data/generated/decorations.json'
import armor from '../src/data/generated/armor.json'
import type { ArmorSeries, Decoration, Item, Monster, Skill } from '../src/data/types'

const M = monsters as Monster[]
const I = new Map((items as Item[]).map((i) => [i.id, i]))
const S = new Map((skills as Skill[]).map((s) => [s.id, s]))
const D = decorations as Decoration[]
const A = armor as ArmorSeries[]
const itemName = (id: string) => I.get(id)?.name

describe('モンスター', () => {
  const rathalos = M.find((m) => m.name === 'リオレウス')!

  it('大型モンスターがそろっている', () => {
    const large = M.filter((m) => m.large).map((m) => m.name)
    expect(large.length).toBeGreaterThanOrEqual(78)
    for (const n of ['リオレウス', 'メル・ゼナ', '原初を刻むメル・ゼナ', 'ガイアデルム', '傀異克服シャガルマガラ', 'エスピナス亜種']) {
      expect(large).toContain(n)
    }
  })

  it('リオレウスの頭の肉質が MHRice と同じ', () => {
    expect(rathalos.species).toBe('飛竜種')
    const head = rathalos.hitzones.find((h) => h.part === '頭部')!
    expect([head.slash, head.impact, head.shot, head.fire, head.water, head.ice, head.thunder, head.dragon, head.stun])
      .toEqual([65, 70, 60, 0, 15, 15, 20, 30, 100])
  })

  it('マスターの報酬に火竜の素材が入っている', () => {
    const target = rathalos.rewards.master!.find((t) => t.label.startsWith('クエスト報酬'))!
    expect(target.entries.map((e) => itemName(e.itemId))).toContain('火竜の天鱗')
    for (const t of rathalos.rewards.master!) expect(t.entries.every((e) => e.prob > 0 && I.has(e.itemId))).toBe(true)
  })

  it('傀異討究の報酬が Lv300 まで、Lv帯ごとにある', () => {
    const bands = rathalos.anomaly.filter((a) => a.lvMax > 0)
    expect(bands[0]!.lvMin).toBe(1)
    expect(Math.max(...bands.map((a) => a.lvMax))).toBe(300)
    expect(bands.some((a) => a.special)).toBe(true)
    // Lv帯が上がると、剥ぎ取りの傀異化素材も上位のものになる
    expect(itemName(bands[0]!.carve!.itemId)).toBe('傀異化した凶鱗')
    expect(itemName(bands.at(-1)!.carve!.itemId)).toBe('傀異化した凶厚鱗')
  })

  it('状態異常は、使わないものを出さず、数値が正しい並び', () => {
    for (const m of M.filter((x) => x.large)) {
      for (const c of Object.values(m.conditions)) {
        expect(c.base).toBeGreaterThan(0)
        expect(c.max).toBeGreaterThanOrEqual(c.base)
      }
    }
  })
})

describe('装飾品・スキル', () => {
  it('珠のスロットLvとスキルが合っている', () => {
    const check = (name: string, slotLv: number, skill: string, lv: number) => {
      const d = D.find((x) => x.name === name)!
      expect([d.slotLv, S.get(d.skillId)?.name, d.skillLv]).toEqual([slotLv, skill, lv])
    }
    check('攻撃珠【２】', 2, '攻撃', 1)
    check('達人珠【２】', 2, '見切り', 1)
    check('耐火珠Ⅲ【４】', 4, '火耐性', 3)
    check('刃鱗珠Ⅱ【４】', 4, '刃鱗磨き', 2)
  })

  it('すべての珠がスロットLv1〜4で、知っているスキルを持つ', () => {
    expect(D.length).toBeGreaterThan(200)
    for (const d of D) {
      expect(d.slotLv).toBeGreaterThanOrEqual(1)
      expect(d.slotLv).toBeLessThanOrEqual(4)
      expect(S.has(d.skillId)).toBe(true)
    }
  })

  it('スキルは名前と、最大Lvぶんの説明を持つ', () => {
    for (const s of S.values()) {
      expect(s.name).not.toBe('')
      expect(s.levels.length).toBe(s.maxLevel)
    }
    expect([...S.values()].map((s) => s.name)).toEqual(expect.arrayContaining(['攻撃', '見切り', '超会心', '業鎧【修羅】', '狂竜症【蝕】']))
  })
})

describe('防具', () => {
  it('レザーＸ：5部位・マスター・スロットとスキルがある', () => {
    const s = A.find((x) => x.name === 'レザーＸ')!
    expect(s.rank).toBe('master')
    expect(s.pieces.map((p) => p.part)).toEqual(['head', 'chest', 'arm', 'waist', 'leg'])
    const head = s.pieces[0]!
    expect(head.name).toBe('レザーＸヘッド')
    expect(head.slots).toEqual([4, 1])
    expect(head.skills.map((k) => S.get(k.skillId)?.name)).toContain('地質学')
  })

  it('スロットは大きい順・Lv1〜4、スキルと素材は知っているものだけ', () => {
    for (const s of A) {
      for (const p of s.pieces) {
        expect([...p.slots].sort((a, b) => b - a)).toEqual(p.slots)
        expect(p.slots.every((v) => v >= 1 && v <= 4)).toBe(true)
        expect(p.skills.every((k) => S.has(k.skillId))).toBe(true)
        expect(p.materials.every((m) => (m.itemId ? I.has(m.itemId) : !!m.category))).toBe(true)
      }
    }
  })
})
