import { describe, expect, it } from 'vitest'
import rowsJson from '../src/data/generated/search-index.json'
import monstersJson from '../src/data/generated/monsters.json'
import itemsJson from '../src/data/generated/items.json'
import gatheringJson from '../src/data/generated/gathering.json'
import questsJson from '../src/data/generated/quests.json'
import decosJson from '../src/data/generated/decorations.json'
import armorJson from '../src/data/generated/armor.json'
import weaponsJson from '../src/data/generated/weapons.json'
import type { ArmorSeries, Decoration, GatheringMap, Item, Monster, Quest, SearchRow, Weapon } from '../src/data/types'
import { ALIASES } from '../src/data/aliases'
import { groupByKind, normalizeQuery, prepareRows, search } from '../src/lib/search'
import { ailmentRanking, breakables, elementRanking, elementStars, weakParts } from '../src/lib/monster'
import { anomalySources, gatheringSources, itemUses, monsterSources, questSources } from '../src/lib/item-sources'

const rows = prepareRows(rowsJson as SearchRow[])
const monsters = monstersJson as Monster[]
const large = monsters.filter((m) => m.large)
const items = itemsJson as Item[]
const byName = (n: string) => monsters.find((m) => m.name === n)!
const item = (n: string) => items.find((i) => i.name === n)!

describe('検索', () => {
  it('ひらがな・全角半角・「・」の違いを気にしない', () => {
    expect(normalizeQuery('ごあ まがら')).toBe(normalizeQuery('ゴア・マガラ'))
    expect(normalizeQuery('ＬＶ')).toBe('lv')
  })

  it('名前の一部で見つかる（れうす → リオレウス）', () => {
    const names = search(rows, 'れうす').map((h) => h.name)
    expect(names).toContain('リオレウス')
    expect(names).toContain('リオレウス希少種')
  })

  it('漢字の名前を読み仮名で探せる（じゃくてん → 弱点特効）', () => {
    expect(search(rows, 'じゃくてん')[0]!.name).toBe('弱点特効')
  })

  it('略称で探せる（弱特・マガド）', () => {
    expect(search(rows, '弱特', ALIASES)[0]!.name).toBe('弱点特効')
    expect(search(rows, 'まがど', ALIASES)[0]!.name).toBe('マガイマガド')
  })

  it('ぴったりの名前がいちばん上。種類で絞れる', () => {
    expect(search(rows, '見切り')[0]).toMatchObject({ kind: 'skill', name: '見切り' })
    const onlySkills = search(rows, '耐性', {}, new Set(['skill']))
    expect(onlySkills.length).toBeGreaterThan(0)
    expect(onlySkills.every((h) => h.kind === 'skill')).toBe(true)
  })

  it('種類ごとにまとめる', () => {
    const groups = groupByKind(search(rows, 'レウス', ALIASES))
    expect(groups[0]!.kind).toBe('monster')
  })

  it('略称の行き先は、全部本当にある名前', () => {
    const all = new Set((rowsJson as SearchRow[]).map((r) => r[2]))
    for (const names of Object.values(ALIASES)) for (const n of names) expect(all.has(n), n).toBe(true)
  })
})

describe('モンスターの対策', () => {
  it('リオレウス：龍がいちばん効き、頭が斬撃の弱点', () => {
    const r = byName('リオレウス')
    expect(elementRanking(r)[0]).toMatchObject({ element: 'dragon', value: 30, part: '頭部', stars: 3 })
    expect(elementRanking(r).find((e) => e.element === 'fire')!.stars).toBe(0)
    expect(weakParts(r, 'slash')[0]).toMatchObject({ part: '頭部', value: 65 })
  })

  it('★は 25以上で3つ、20以上で2つ、15以上で1つ', () => {
    expect([30, 25, 20, 15, 10].map(elementStars)).toEqual([3, 3, 2, 1, 0])
  })

  it('状態異常は、ほかのモンスターと比べて効きやすい順（効きやすい → 効きにくい）', () => {
    const a = ailmentRanking(byName('リオレウス'), large)
    expect(a.map((x) => x.percentile)).toEqual([...a.map((x) => x.percentile)].sort((x, y) => x - y))
    const order = { easy: 0, normal: 1, hard: 2 }
    expect(a.map((x) => order[x.ease])).toEqual([...a.map((x) => order[x.ease])].sort((x, y) => x - y))
    expect(a.map((x) => x.key)).toContain('poison')
  })

  it('してくる状態異常：リオレウスは火やられと毒、マガイマガドは鬼火やられ', () => {
    expect(byName('リオレウス').inflicts.map((i) => i.kind)).toEqual(['fire', 'poison'])
    expect(byName('マガイマガド').inflicts.map((i) => i.kind)).toContain('hellfire')
    expect(byName('ゴア・マガラ').inflicts.map((i) => i.kind)).toContain('frenzy')
  })

  it('壊せる部位と、尻尾を切れるか', () => {
    const b = breakables(byName('リオレウス'))
    expect(b.parts).toEqual(expect.arrayContaining(['頭部', '翼']))
    expect(b.severable).toBe(true)
  })
})

describe('素材の入手先と使い道', () => {
  it('火竜の逆鱗：リオレウスから出る', () => {
    const s = monsterSources(item('火竜の逆鱗').id, monsters)
    expect(s.some((x) => x.monsterName === 'リオレウス' && x.rank === 'high')).toBe(true)
  })

  it('カブレライト鉱石：マスターランクの大社跡で採れる', () => {
    const g = gatheringSources(item('カブレライト鉱石').id, gatheringJson as GatheringMap[])
    expect(g.some((x) => x.mapName === '大社跡' && x.rank === 'master')).toBe(true)
  })

  it('傀異化した凶鱗：傀異討究で出る（Lv帯つき）', () => {
    const a = anomalySources(item('傀異化した凶鱗').id, monsters)
    expect(a.length).toBeGreaterThan(0)
    expect(a[0]!.lvMin).toBeGreaterThan(0)
  })

  it('クエスト報酬も探せる', () => {
    const anyQuestItem = (questsJson as Quest[]).flatMap((q) => q.rewards.flatMap((t) => t.entries))[0]!
    expect(questSources(anyQuestItem.itemId, questsJson as Quest[]).length).toBeGreaterThan(0)
  })

  it('使い道：火竜の逆鱗はレウス装備に使う', () => {
    const u = itemUses(item('火竜の逆鱗'), {
      decorations: decosJson as Decoration[],
      armor: armorJson as ArmorSeries[],
      weapons: weaponsJson as Weapon[],
    })
    expect(u.some((x) => x.kind === 'armor' && x.name.includes('レウス'))).toBe(true)
  })
})
