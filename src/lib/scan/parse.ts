// 読み取った文字の行から、護石・珠の中身を取り出す。
// 画面のどこに何が出るかはまだ決め打ちしていない（実物の写真で確かめてから位置を決める）。
// いまは「行ごとに名前を探し、その後ろの数字を見る」やり方。

import { matchLine, type VocabEntry } from './text'

export interface CharmSkillRead {
  skillId: string
  name: string
  /** 読めなかったら null（画面で選んでもらう） */
  level: number | null
  score: number
}

export interface CharmRead {
  skills: CharmSkillRead[]
  /** 例：[2, 1, 0]。読めなかったら null */
  slots: number[] | null
}

/** 「Lv2」「LV.2」「Lv 2」などから数字を取る。ないときは名前のすぐ後ろの数字 */
export function readLevel(rest: string, maxLevel: number): number | null {
  // normalize 済みなので「lv」は「Iv」になっている
  const m = rest.match(/^\D{0,3}?[LI][VＶ]\D{0,2}?([1-7])/i) ?? rest.match(/^\D{0,2}([1-7])/)
  if (!m) return null
  const lv = Number(m[1])
  return lv >= 1 && lv <= maxLevel ? lv : null
}

/**
 * スロットの並びを探す。ゲームでは丸数字のアイコンで出るので、
 * OCR は「①②」「1 2 ー」「(2)(1)」などいろいろに読む。3つ分そろった並びだけを使う。
 */
export function readSlots(lines: string[]): number[] | null {
  for (const raw of lines) {
    // 丸数字が並んでいるところ（「スロット ②①ー」のように前に文字があってもよい）
    const run = raw.match(/[①②③④](?:\s*[①②③④])*/)
    if (run) return pad3([...run[0]].map((ch) => '①②③④'.indexOf(ch) + 1).filter((n) => n > 0))
    // 「2-1-0」「210」「2 1 ー」のように、スロットだけの部分（「スロット」の後ろか、行まるごと）
    const s = raw.normalize('NFKC').replace(/\s/g, '').replace(/^.*スロット/, '')
    const m =
      s.match(/^[(（]?([0-4ー\-一])[)）]?[(（]?([0-4ー\-一])[)）]?[(（]?([0-4ー\-一])[)）]?$/) ??
      // 「4-0-0」のように、間に区切りが入っている
      s.match(/^([0-4ー\-一])[\-ー一/]([0-4ー\-一])[\-ー一/]([0-4ー\-一])$/)
    if (m) return pad3([m[1], m[2], m[3]].map((c) => (/[0-4]/.test(c!) ? Number(c) : 0)))
  }
  return null
}

function pad3(nums: number[]): number[] {
  const out = nums.filter((n) => n > 0).sort((a, b) => b - a)
  while (out.length < 3) out.push(0)
  return out.slice(0, 3)
}

/** 護石：スキルは2つまで。maxLevel はそのスキルが護石に付く最大Lv（錬金の表から） */
export function parseCharm(
  lines: string[],
  skills: VocabEntry<{ id: string; maxLevel: number }>[],
): CharmRead {
  const found: CharmSkillRead[] = []
  for (const line of lines) {
    const hit = matchLine(line, skills)
    if (!hit || found.some((f) => f.skillId === hit.entry.value.id)) continue
    found.push({
      skillId: hit.entry.value.id,
      name: hit.entry.label,
      level: readLevel(hit.rest, hit.entry.value.maxLevel),
      score: hit.score,
    })
  }
  // 3つ以上見つかったら、よく当てはまった2つにしぼる（並びは画面の上からの順のまま）
  const top = [...found].sort((a, b) => b.score - a.score).slice(0, 2)
  return { skills: found.filter((f) => top.includes(f)), slots: readSlots(lines) }
}

export interface DecoRead {
  decoId: string
  name: string
  /** 読めなかったら null */
  count: number | null
  score: number
}

/** 珠の一覧：1行に「珠の名前 … 個数」 */
export function parseDecoList(lines: string[], decos: VocabEntry<{ id: string }>[]): DecoRead[] {
  const out: DecoRead[] = []
  for (const line of lines) {
    const hit = matchLine(line, decos)
    if (!hit || out.some((o) => o.decoId === hit.entry.value.id)) continue
    // 名前の後ろの「【2】」を飛ばして、最後に出てくる数字を個数とみる
    const rest = hit.rest.replace(/^[【\[(（]?[1-4][】\])）]?/, '')
    const m = rest.match(/(\d{1,3})\D*$/)
    out.push({ decoId: hit.entry.value.id, name: hit.entry.label, count: m ? Number(m[1]) : null, score: hit.score })
  }
  return out
}

/** 何回か続けて同じ結果になったら「確定してよさそう」とする */
export class Settler {
  private history: string[] = []
  constructor(private readonly need = 3) {}
  /** 結果のキーを入れる。そろったら true */
  push(key: string): boolean {
    this.history.push(key)
    if (this.history.length > this.need) this.history.shift()
    return key !== '' && this.history.length === this.need && this.history.every((k) => k === key)
  }
  /** いま何回続けて同じか */
  get streak(): number {
    const last = this.history[this.history.length - 1]
    if (!last) return 0
    let n = 0
    for (let i = this.history.length - 1; i >= 0 && this.history[i] === last; i--) n++
    return n
  }
  reset() {
    this.history = []
  }
}
