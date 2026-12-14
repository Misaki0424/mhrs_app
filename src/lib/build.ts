// 装備をくむ：選んだ装備に、持っている珠を自動ではめる計算（画面とテストで同じものを使う）
//
// 考え方
// - 欲しいスキルは「上にあるほど優先」。上のスキルをできるだけ高い Lv にし、その次に下のスキル…の順で一番いいものを探す
// - 同じ結果なら、小さいスロットの珠ですむ組み合わせ（大きいスロットを残す）を選ぶ
// - 珠がスロットに入るかは「大きい順に並べて、それぞれ同じ順のスロット以下か」で分かる
import type { ArmorPart, Decoration } from '../data/types'

export type SlotSource = 'weapon' | ArmorPart | 'charm'
export const SLOT_SOURCES: SlotSource[] = ['weapon', 'head', 'chest', 'arm', 'waist', 'leg', 'charm']

export interface SlotRef {
  source: SlotSource
  /** その装備の何番目のスロットか（0から） */
  index: number
  lv: number
}

export interface Want {
  skillId: string
  lv: number
}

export interface BuildInput {
  slots: SlotRef[]
  /** 装備と護石だけでのスキル Lv */
  base: ReadonlyMap<string, number>
  wants: Want[]
  decorations: Decoration[]
  /** 持っている珠の数。null なら「いくつでもある」として計算する（足りない珠を調べる時） */
  owned: ReadonlyMap<string, number> | null
  /** スキルの最大 Lv */
  maxLevel: ReadonlyMap<string, number>
}

export interface Placement {
  slot: SlotRef
  decoId: string
}

export interface WantResult {
  skillId: string
  /** 欲しい Lv（最大 Lv をこえる分は切る） */
  want: number
  /** 装備と護石だけの Lv */
  base: number
  /** 珠を入れたあとの Lv */
  got: number
}

export interface BuildResult {
  placements: Placement[]
  freeSlots: SlotRef[]
  wants: WantResult[]
  complete: boolean
  /** 計算を途中でやめた（組み合わせが多すぎた）。その時点で一番いいものを返している */
  truncated: boolean
}

interface Option {
  /** この選び方で上がる Lv（必要な分まで） */
  gain: number
  /** 使う珠（ID と、入るスロットの Lv）。大きいスロットの順 */
  decos: { id: string; slotLv: number }[]
  /** 使うスロット Lv の合計（小さいほどよい） */
  cost: number
}

/** 1つのスキルの、珠の選び方の一覧（上がる Lv が高い順 → 小さいスロットの順） */
export function skillOptions(
  decos: Decoration[],
  need: number,
  owned: ReadonlyMap<string, number> | null,
  maxPieces: number,
): Option[] {
  const usable = decos
    .filter((d) => owned === null || (owned.get(d.id) ?? 0) > 0)
    .sort((a, b) => b.skillLv - a.skillLv || a.slotLv - b.slotLv)
  const out: Option[] = [{ gain: 0, decos: [], cost: 0 }]
  if (need <= 0 || !usable.length) return out

  const counts = new Array<number>(usable.length).fill(0)
  const walk = (i: number, sum: number, pieces: number) => {
    if (i === usable.length) {
      if (!pieces) return
      // むだな珠がない（どれか1つ外すと必要な Lv に届かなくなる）ものだけ
      const minLv = Math.min(...usable.filter((_, k) => counts[k]! > 0).map((d) => d.skillLv))
      if (sum > need && sum - minLv >= need) return
      const list: { id: string; slotLv: number }[] = []
      usable.forEach((d, k) => {
        for (let n = 0; n < counts[k]!; n++) list.push({ id: d.id, slotLv: d.slotLv })
      })
      list.sort((a, b) => b.slotLv - a.slotLv)
      out.push({ gain: Math.min(need, sum), decos: list, cost: list.reduce((s, d) => s + d.slotLv, 0) })
      return
    }
    const d = usable[i]!
    const have = owned === null ? Infinity : owned.get(d.id) ?? 0
    const upTo = Math.min(have, maxPieces - pieces, Math.ceil(Math.max(0, need - sum) / d.skillLv))
    for (let n = 0; n <= upTo; n++) {
      counts[i] = n
      walk(i + 1, sum + n * d.skillLv, pieces + n)
    }
    counts[i] = 0
  }
  walk(0, 0, 0)
  return out.sort((a, b) => b.gain - a.gain || a.cost - b.cost || a.decos.length - b.decos.length)
}

/** 珠（スロット Lv の一覧）が、スロットに全部入るか */
export function fits(decoLvs: number[], slotLvs: number[]): boolean {
  if (decoLvs.length > slotLvs.length) return false
  const d = [...decoLvs].sort((a, b) => b - a)
  const s = [...slotLvs].sort((a, b) => b - a)
  return d.every((lv, i) => lv <= s[i]!)
}

/** 珠を、入る中で一番小さいスロットに順に入れる（大きい珠から） */
export function place(decos: { id: string; slotLv: number }[], slots: SlotRef[]): { placements: Placement[]; free: SlotRef[] } {
  const free = [...slots]
  const placements: Placement[] = []
  for (const d of [...decos].sort((a, b) => b.slotLv - a.slotLv)) {
    let best = -1
    free.forEach((s, i) => {
      if (s.lv >= d.slotLv && (best < 0 || s.lv < free[best]!.lv)) best = i
    })
    if (best < 0) continue
    placements.push({ slot: free[best]!, decoId: d.id })
    free.splice(best, 1)
  }
  const order = (s: SlotRef) => SLOT_SOURCES.indexOf(s.source) * 10 + s.index
  placements.sort((a, b) => order(a.slot) - order(b.slot))
  free.sort((a, b) => order(a) - order(b))
  return { placements, free }
}

const NODE_LIMIT = 200_000

export function solve(input: BuildInput): BuildResult {
  const slotLvs = input.slots.map((s) => s.lv).filter((lv) => lv > 0)
  const bySkill = new Map<string, Decoration[]>()
  for (const d of input.decorations) {
    const list = bySkill.get(d.skillId) ?? []
    list.push(d)
    bySkill.set(d.skillId, list)
  }

  // 同じスキルが2回あれば、上の方だけ使う
  const seen = new Set<string>()
  const wants: WantResult[] = []
  for (const w of input.wants) {
    if (seen.has(w.skillId)) continue
    seen.add(w.skillId)
    const max = input.maxLevel.get(w.skillId) ?? w.lv
    const base = input.base.get(w.skillId) ?? 0
    wants.push({ skillId: w.skillId, want: Math.max(0, Math.min(w.lv, max)), base, got: base })
  }

  const options = wants.map((w) =>
    skillOptions(bySkill.get(w.skillId) ?? [], w.want - w.base, input.owned, slotLvs.length),
  )

  // 上のスキルから順に選び方を決めていく。いま一番いいもの（best）より悪くなると分かったら、そこで打ち切る
  let best: { gains: number[]; cost: number; decos: { id: string; slotLv: number }[] } | null = null
  let nodes = 0
  let truncated = false
  const gains: number[] = []
  const chosen: { id: string; slotLv: number }[] = []

  const compare = (a: number[], b: number[], upTo: number) => {
    for (let i = 0; i < upTo; i++) if (a[i] !== b[i]) return a[i]! - b[i]!
    return 0
  }
  const walk = (k: number, cost: number) => {
    if (++nodes > NODE_LIMIT) {
      truncated = true
      return
    }
    if (best) {
      const c = compare(gains, best.gains, k)
      if (c < 0) return
      // ここまで同じで、残りを全部満たしても best と同じにしかならず、もう重いなら打ち切り
      if (c === 0 && cost >= best.cost && best.gains.slice(k).every((g, i) => g === options[k + i]![0]!.gain)) return
    }
    if (k === options.length) {
      const c = best ? compare(gains, best.gains, k) : 1
      if (c > 0 || (c === 0 && cost < best!.cost))
        best = { gains: [...gains], cost, decos: [...chosen] }
      return
    }
    for (const o of options[k]!) {
      if (truncated) return
      if (o.decos.length && !fits([...chosen, ...o.decos].map((d) => d.slotLv), slotLvs)) continue
      gains.push(o.gain)
      chosen.push(...o.decos)
      walk(k + 1, cost + o.cost)
      chosen.length -= o.decos.length
      gains.pop()
    }
  }
  walk(0, 0)

  const picked = (best as { decos: { id: string; slotLv: number }[] } | null)?.decos ?? []
  const { placements, free } = place(picked, input.slots.filter((s) => s.lv > 0))
  const decoById = new Map(input.decorations.map((d) => [d.id, d]))
  for (const p of placements) {
    const d = decoById.get(p.decoId)!
    const w = wants.find((x) => x.skillId === d.skillId)
    if (w) w.got += d.skillLv
  }
  for (const w of wants) w.got = Math.min(w.got, input.maxLevel.get(w.skillId) ?? w.got)
  return { placements, freeSlots: free, wants, complete: wants.every((w) => w.got >= w.want), truncated }
}

export interface Shortage {
  skillId: string
  /** 足りない Lv */
  missingLv: number
  /** 'decos'：珠が足りない（あれば届く）／ 'slots'：珠があってもスロットが足りない ／ 'none'：このスキルの珠がない */
  reason: 'decos' | 'slots' | 'none'
}

export interface Advice {
  shortages: Shortage[]
  /** あと何個あれば届くか（珠ごと） */
  needDecos: { decoId: string; more: number }[]
}

/** 届かなかったスキルについて、珠が足りないのか、スロットが足りないのかを調べる */
export function advise(input: BuildInput, result: BuildResult): Advice {
  if (result.complete) return { shortages: [], needDecos: [] }
  const ideal = input.owned ? solve({ ...input, owned: null }) : result
  const hasDeco = new Set(input.decorations.map((d) => d.skillId))
  const shortages: Shortage[] = []
  for (const w of result.wants) {
    if (w.got >= w.want) continue
    const iw = ideal.wants.find((x) => x.skillId === w.skillId)!
    shortages.push({
      skillId: w.skillId,
      missingLv: w.want - w.got,
      reason: !hasDeco.has(w.skillId) ? 'none' : iw.got > w.got ? 'decos' : 'slots',
    })
  }
  const needDecos: { decoId: string; more: number }[] = []
  if (input.owned && ideal !== result) {
    const use = new Map<string, number>()
    for (const p of ideal.placements) use.set(p.decoId, (use.get(p.decoId) ?? 0) + 1)
    for (const [id, n] of use) {
      const more = n - (input.owned.get(id) ?? 0)
      if (more > 0) needDecos.push({ decoId: id, more })
    }
  }
  return { shortages, needDecos }
}

/** 装備・護石のスキルを足す */
export function sumSkills(lists: { skillId: string; lv: number }[][]): Map<string, number> {
  const out = new Map<string, number>()
  for (const list of lists) for (const s of list) out.set(s.skillId, (out.get(s.skillId) ?? 0) + s.lv)
  return out
}
