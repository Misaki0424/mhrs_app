// 護石の入力のきまり（画面とテストで同じものを使う）

export type Slots = [number, number, number]

export interface CharmInput {
  skill1Id: string
  skill1Lv: number
  skill2Id: string | null
  skill2Lv: number | null
  slots: Slots
  memo: string
}

export interface Charm extends CharmInput {
  id: string
  createdAt: string
}

/** スロットを大きい順に並べる（0 は「なし」） */
export function sortSlots(s: readonly number[]): Slots {
  const out = [...s].map((n) => Math.max(0, Math.min(4, Math.trunc(n) || 0))).sort((a, b) => b - a)
  while (out.length < 3) out.push(0)
  return [out[0]!, out[1]!, out[2]!]
}

/** スロットの表示：「2-1-ー」 */
export function slotLabel(s: readonly number[]): string {
  return sortSlots(s).map((n) => (n ? String(n) : 'ー')).join('-')
}

/**
 * 入力のまちがいを探す。なければ空。
 * maxLevel：そのスキルが護石に付く最大Lv（錬金の表から）
 */
export function charmProblems(c: CharmInput, maxLevel: ReadonlyMap<string, number>): string[] {
  const out: string[] = []
  const max1 = maxLevel.get(c.skill1Id)
  if (!c.skill1Id) out.push('1つ目のスキルを選んでください')
  else if (max1 === undefined) out.push('1つ目のスキルは護石に付きません')
  else if (!(c.skill1Lv >= 1 && c.skill1Lv <= max1)) out.push(`1つ目のスキルの Lv は 1〜${max1} です`)
  if (c.skill2Id) {
    const max2 = maxLevel.get(c.skill2Id)
    if (c.skill2Id === c.skill1Id) out.push('2つ目に1つ目と同じスキルは選べません')
    else if (max2 === undefined) out.push('2つ目のスキルは護石に付きません')
    else if (!(c.skill2Lv !== null && c.skill2Lv >= 1 && c.skill2Lv <= max2)) out.push(`2つ目のスキルの Lv は 1〜${max2} です`)
  }
  if (c.memo.length > 200) out.push('メモは200文字までです')
  return out
}

/** 同じ護石（スキル・Lv・スロットが同じ）がもうあるか */
export function sameCharm(a: CharmInput, b: CharmInput): boolean {
  const key = (c: CharmInput) =>
    JSON.stringify([
      [[c.skill1Id, c.skill1Lv], [c.skill2Id, c.skill2Lv]].filter((x) => x[0]).sort(),
      sortSlots(c.slots),
    ])
  return key(a) === key(b)
}

/** よく使うスキル（これまでに入れた護石で多い順） */
export function frequentSkills(charms: CharmInput[], limit = 12): string[] {
  const count = new Map<string, number>()
  for (const c of charms)
    for (const id of [c.skill1Id, c.skill2Id]) if (id) count.set(id, (count.get(id) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id)
}

/** 珠の「上限の目安」：そのスキルの最大Lvに届く数（例：攻撃 Lv7・珠1つで Lv1 → 7個） */
export function decoCap(skillMaxLevel: number, decoSkillLevel: number): number {
  return Math.max(1, Math.ceil(skillMaxLevel / Math.max(1, decoSkillLevel)))
}
