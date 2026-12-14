// 1つの検索ボックスで、モンスター・素材・スキルなどをまとめて探す。
// ひらがな・カタカナ・全角半角・「・」や空白の違いは気にしない。漢字の名前は読み仮名でも探せる。
import type { SearchKind, SearchRow } from '../data/types'

export const SEARCH_KIND_LABEL: Record<SearchKind, string> = {
  monster: 'モンスター', item: '素材・アイテム', skill: 'スキル', deco: '珠', armor: '防具', weapon: '武器', quest: 'クエスト', map: '採取マップ',
}
const KIND_ORDER: SearchKind[] = ['monster', 'item', 'skill', 'deco', 'armor', 'weapon', 'quest', 'map']

/** 比べるための形：全角半角・ひらがな→カタカナ・英字は小文字・空白や「・」をなくす */
export function normalizeQuery(s: string): string {
  let out = ''
  for (const ch of s.normalize('NFKC').toLowerCase()) {
    const code = ch.codePointAt(0)!
    const c = code >= 0x3041 && code <= 0x3096 ? String.fromCodePoint(code + 0x60) : ch
    if (/[\s・･.]/.test(c)) continue
    out += c
  }
  return out
}

export interface SearchHit {
  kind: SearchKind
  id: string
  name: string
  score: number
}

export interface PreparedRow {
  row: SearchRow
  name: string
  reading: string
}

/** 名前の一覧を、比べる形にしておく（1回だけ） */
export function prepareRows(rows: SearchRow[]): PreparedRow[] {
  return rows.map((row) => ({ row, name: normalizeQuery(row[2]), reading: normalizeQuery(row[3]) }))
}

export function search(
  rows: PreparedRow[],
  query: string,
  aliases: Record<string, string[]> = {},
  kinds?: ReadonlySet<SearchKind>,
  limit = 60,
): SearchHit[] {
  const q = normalizeQuery(query)
  if (!q) return []
  // 略称：打った言葉で始まる略称の、正式な名前
  const aliasNames = new Set<string>()
  for (const [alias, names] of Object.entries(aliases)) {
    if (normalizeQuery(alias).startsWith(q)) names.forEach((n) => aliasNames.add(normalizeQuery(n)))
  }
  const hits: SearchHit[] = []
  for (const p of rows) {
    const [kind, id, name] = p.row
    if (kinds && !kinds.has(kind)) continue
    let score = 0
    if (p.name === q) score = 100
    else if (aliasNames.has(p.name)) score = 90
    else if (p.name.startsWith(q)) score = 80
    else if (p.reading.startsWith(q)) score = 70
    else if (p.name.includes(q)) score = 60
    else if (p.reading.includes(q)) score = 50
    if (score) hits.push({ kind, id, name, score })
  }
  return hits
    .sort(
      (a, b) =>
        b.score - a.score || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.length - b.name.length,
    )
    .slice(0, limit)
}

/** 種類ごとにまとめる（並びは KIND_ORDER） */
export function groupByKind(hits: SearchHit[]): { kind: SearchKind; hits: SearchHit[] }[] {
  return KIND_ORDER.map((kind) => ({ kind, hits: hits.filter((h) => h.kind === kind) })).filter((g) => g.hits.length)
}
