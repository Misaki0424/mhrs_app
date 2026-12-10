import { describe, expect, it } from 'vitest'
import { allowedDistance, findApprox, matchLine, normalize, vocab } from '../src/lib/scan/text'
import { parseCharm, parseDecoList, readLevel, readSlots, Settler } from '../src/lib/scan/parse'
import { groupRows } from '../src/lib/scan/rows'
import { localThreshold, otsu, splitLevel } from '../src/lib/scan/image'
import { charmSkillVocab, decoVocab, nameVocab } from '../src/lib/scan/vocab'

describe('文字をそろえる', () => {
  it('全角半角・ひらがな・似た字・空白をそろえる', () => {
    expect(normalize('ｶﾌﾞﾚﾗｲﾄ 鉱石')).toBe(normalize('カブレライト鉱石'))
    expect(normalize('ふるちゃーじ')).toBe(normalize('フルチャージ'))
    expect(normalize('フルチャ一ジ')).toBe(normalize('フルチャージ')) // 漢字の一
    expect(normalize('体カ回復量UP')).toBe(normalize('体力回復量ＵＰ'))
    expect(normalize('耐火珠lll【４】')).toBe(normalize('耐火珠Ⅲ【4】'))
  })

  it('前後に余計な文字があっても、名前が入っているかを見つける', () => {
    expect(findApprox('ミキリ', 'XミキリLv2').distance).toBe(0)
    expect(findApprox('ミキリ', 'XミキリLv2').end).toBe(4)
    expect(findApprox('ジャクテントッコウ', 'ジャクテンドッコウ').distance).toBe(1)
  })

  it('短い名前ほど、ちがいを許さない', () => {
    expect(allowedDistance(2)).toBe(0)
    expect(allowedDistance(4)).toBe(1)
    expect(allowedDistance(10)).toBe(3)
  })

  it('同じくらい当てはまるなら長い名前を選ぶ', () => {
    const v = vocab([{ label: '攻撃', value: 1 }, { label: '攻撃珠', value: 2 }])
    expect(matchLine('攻撃珠【2】', v)?.entry.value).toBe(2)
  })
})

describe('護石を読む', () => {
  const skills = charmSkillVocab()

  it('護石に付かないスキルは候補にない（錬金の表にあるものだけ）', () => {
    const names = skills.map((s) => s.label)
    expect(names).toContain('弱点特効')
    expect(names).not.toContain('風雷合一')
    expect(names).not.toContain('弓溜め段階解放')
  })

  it('Lv は「Lv2」「lv.2」「LV 2」「２」のどれでも読む。最大Lvより上は読めなかった扱い', () => {
    expect(readLevel(normalize('Lv2'), 3)).toBe(2)
    expect(readLevel(normalize('lv.2'), 3)).toBe(2)
    expect(readLevel(normalize('ＬＶ ２'), 3)).toBe(2)
    expect(readLevel(normalize(' 1'), 3)).toBe(1)
    expect(readLevel(normalize('Lv5'), 3)).toBeNull()
    expect(readLevel('', 3)).toBeNull()
  })

  it('スロットは丸数字でも、数字とーの並びでも読む', () => {
    expect(readSlots(['②①ー'])).toEqual([2, 1, 0])
    expect(readSlots(['① ③'])).toEqual([3, 1, 0])
    expect(readSlots(['2 1 ー'])).toEqual([2, 1, 0])
    expect(readSlots(['4-0-0'])).toEqual([4, 0, 0])
    expect(readSlots(['護石 スロット ②①ー'])).toEqual([2, 1, 0])
    expect(readSlots(['スロット 2-1-0'])).toEqual([2, 1, 0])
    expect(readSlots(['攻撃 Lv2'])).toBeNull()
  })

  it('読み間違いが混ざった行から、スキル・Lv・スロットを取り出す', () => {
    const r = parseCharm(['護石', '弱点特効 Lv2', 'フルチャ一ジ lv1', '②①ー', 'レア7'], skills)
    expect(r.skills.map((s) => [s.name, s.level])).toEqual([
      ['弱点特効', 2],
      ['フルチャージ', 1],
    ])
    expect(r.slots).toEqual([2, 1, 0])
  })

  it('スキルが見つからない行ばかりなら空', () => {
    expect(parseCharm(['なにもない', '12345'], skills).skills).toEqual([])
  })
})

describe('珠の一覧を読む', () => {
  const decos = decoVocab()
  it('名前と個数を読む。【】が崩れても大丈夫', () => {
    const r = parseDecoList(['攻撃珠【2】 12', '耐火珠lll[4] x3', '超心珠【２】'], decos)
    expect(r.map((d) => [d.name, d.count])).toEqual([
      ['攻撃珠【２】', 12],
      ['耐火珠Ⅲ【４】', 3],
      ['超心珠【２】', null],
    ])
  })
})

describe('名前で探す', () => {
  it('アイテム・スキル・珠をまとめて探せる', () => {
    const v = nameVocab()
    expect(matchLine('カブレライト鉱右', v)?.entry.label).toBe('カブレライト鉱石')
    expect(matchLine('見切り', v)?.entry.value.kind).toBe('skill')
  })
})

describe('何回か続けて同じなら確定', () => {
  it('3回続けて同じで、はじめて確定', () => {
    const s = new Settler(3)
    expect(s.push('a')).toBe(false)
    expect(s.push('a')).toBe(false)
    expect(s.push('a')).toBe(true)
    expect(s.push('b')).toBe(false)
    expect(s.streak).toBe(1)
    expect(s.push('')).toBe(false)
  })
})

describe('単語を行にまとめる', () => {
  it('高さがそろった単語を、左から順に1行にする', () => {
    const rows = groupRows([
      { text: 'Lv2', x0: 900, y0: 410, x1: 940, y1: 432 },
      { text: 'フルチャージ', x0: 600, y0: 452, x1: 760, y1: 476 },
      { text: '弱点特効', x0: 600, y0: 408, x1: 700, y1: 434 },
      { text: 'Lv1', x0: 900, y0: 455, x1: 940, y1: 475 },
    ])
    expect(rows).toEqual(['弱点特効 Lv2', 'フルチャージ Lv1'])
  })
})

describe('白黒の境目', () => {
  it('暗い山と明るい山のあいだで分ける', () => {
    const hist = new Array(256).fill(0)
    hist[30] = 900
    hist[220] = 100
    const th = otsu(hist, 1000)
    expect(th).toBeGreaterThanOrEqual(30)
    expect(th).toBeLessThan(220)
  })
})

describe('文字が少ない画面の白黒の境目', () => {
  it('背景のざらつき（200〜230）は白、濃い文字（20）は黒になる', () => {
    const hist = new Array(256).fill(0)
    for (let v = 200; v <= 230; v++) hist[v] = 30
    hist[20] = 20
    const total = hist.reduce((a: number, b: number) => a + b, 0)
    const th = splitLevel(hist, total)
    expect(th).toBeGreaterThan(20)
    expect(th).toBeLessThan(200)
  })
})

describe('まわりと比べて白黒にする', () => {
  it('シマ模様の背景は白、まわりよりずっと暗い点だけ黒', () => {
    const w = 60
    const h = 20
    const v: number[] = new Array(w * h).fill(0).map((_, i) => (i % 2 ? 210 : 190)) // シマ模様
    v[10 * w + 30] = 20 // 文字の点
    const out = localThreshold(v, w, h, 30, 9)
    expect(out[10 * w + 30]).toBe(0)
    expect([...out].filter((x) => x === 0).length).toBe(1)
  })
})
