// mhrice.json（ゲームのデータを抜き出したもの）を読むための小さな道具。
// 出どころ：MHRice（https://github.com/wwylele/mhrice）。名前の対応のしかたは MHRice の gen_pedia.rs に合わせている。

export type Raw = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

export interface MsgEntry {
  name: string
  guid: string
  content: string[]
}
export interface Msg {
  entries: MsgEntry[]
}

/** content の並び：0 が日本語、1 が英語 */
const JA = 0

/** 色付けのタグや改行コードを外す。使われていない文言（#Rejected#）・空は null */
export function cleanText(s: string | undefined): string | null {
  if (!s) return null
  if (s.includes('#Rejected#')) return null
  const t = s
    .replace(/<[^>]+>/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
  if (t === '') return null
  // 開発用の仮データ（「TU2テスト用」など）は使わない
  if (/テスト|ダミー|^仮/.test(t)) return null
  return t
}

export function ja(e: MsgEntry | undefined): string | null {
  return cleanText(e?.content[JA])
}

export function nameMap(...msgs: (Msg | undefined)[]): Map<string, MsgEntry> {
  const m = new Map<string, MsgEntry>()
  for (const msg of msgs) for (const e of msg?.entries ?? []) if (!m.has(e.name)) m.set(e.name, e)
  return m
}
export function guidMap(...msgs: (Msg | undefined)[]): Map<string, MsgEntry> {
  const m = new Map<string, MsgEntry>()
  for (const msg of msgs) for (const e of msg?.entries ?? []) if (!m.has(e.guid)) m.set(e.guid, e)
  return m
}

/** 最初に見つかった名前の文言（日本語） */
export function pick(map: Map<string, MsgEntry>, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = ja(map.get(k))
    if (v) return v
  }
  return null
}

/** {"Normal": 6} のような ID を [種類, 番号] に。"None" は null */
export function tagged(id: unknown): [string, number] | null {
  if (!id || typeof id !== 'object') return null
  const [k, v] = Object.entries(id as Record<string, number>)[0] ?? []
  if (k === undefined || typeof v !== 'number') return null
  return [k, v]
}

export const pad = (n: number, w: number) => String(n).padStart(w, '0')
