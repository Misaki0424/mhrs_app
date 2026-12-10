// 読み取った文字（OCR の結果）を、ゲームデータの名前に寄せるための道具。
// OCR は「力」と「カ」、「一」と「ー」のような似た字をよく取り違えるので、比べる前に両方を同じ形にそろえる。

/** 見た目がそっくりで、OCR が取り違えやすい字。右側の字にそろえる */
const LOOKALIKE: Record<string, string> = {
  '一': 'ー', '－': 'ー', '―': 'ー', '‐': 'ー', '-': 'ー', '—': 'ー', '–': 'ー',
  '口': 'ロ', '力': 'カ', '工': 'エ', '夕': 'タ', '二': 'ニ', '八': 'ハ', '卜': 'ト', '才': 'オ',
  'へ': 'ヘ', 'べ': 'ベ', 'ぺ': 'ペ',
  // ローマ数字（Ⅱ → II）の l と I
  'l': 'I',
}

/** 比べるための形にそろえる：全角半角・ひらがなカタカナ・似た字・空白や記号の違いをなくす */
export function normalize(s: string): string {
  let out = ''
  for (const ch of s.normalize('NFKC')) {
    const code = ch.codePointAt(0)!
    // ひらがな → カタカナ
    const kana = code >= 0x3041 && code <= 0x3096 ? String.fromCodePoint(code + 0x60) : ch
    const c = LOOKALIKE[kana] ?? kana
    if (/[\s・･.,、。:：;'"`|_~^]/.test(c)) continue
    out += c
  }
  return out
}

export interface SubstringMatch {
  /** 何文字ちがったか（足りない・余計・ちがう字の合計） */
  distance: number
  /** text の中で、名前が終わった位置（この後ろに Lv や個数が続く） */
  end: number
}

/**
 * text のどこかに pattern が（多少ちがっても）入っているかを調べる。
 * 「攻撃Lv2」の中の「攻撃」のように、前後に余計な文字があってもよい。
 */
export function findApprox(pattern: string, text: string): SubstringMatch {
  const m = pattern.length
  const n = text.length
  if (m === 0) return { distance: 0, end: 0 }
  let prev = new Array<number>(m + 1)
  let cur = new Array<number>(m + 1)
  for (let i = 0; i <= m; i++) prev[i] = i
  let best: SubstringMatch = { distance: m, end: 0 }
  for (let j = 1; j <= n; j++) {
    cur[0] = 0 // text のどこから始まってもよい
    for (let i = 1; i <= m; i++) {
      const cost = pattern[i - 1] === text[j - 1] ? 0 : 1
      cur[i] = Math.min(prev[i]! + 1, cur[i - 1]! + 1, prev[i - 1]! + cost)
    }
    if (cur[m]! < best.distance) best = { distance: cur[m]!, end: j }
    ;[prev, cur] = [cur, prev]
  }
  return best
}

/** 名前の長さに対して、何文字までのちがいなら同じとみなすか */
export function allowedDistance(len: number): number {
  if (len <= 2) return 0
  if (len <= 4) return 1
  return Math.floor(len * 0.3)
}

export interface VocabEntry<T> {
  /** 画面に出す名前 */
  label: string
  /** normalize 済みの、比べる用の名前 */
  key: string
  value: T
}

export function vocab<T>(list: { label: string; value: T; key?: string }[]): VocabEntry<T>[] {
  return list
    .map((e) => ({ label: e.label, value: e.value, key: normalize(e.key ?? e.label) }))
    .filter((e) => e.key.length > 0)
}

export interface LineMatch<T> {
  entry: VocabEntry<T>
  distance: number
  /** 0〜1。1 がぴったり */
  score: number
  /** normalize 済みの行の中で、名前の後ろの部分 */
  rest: string
}

/** 1行の中から、いちばんよく当てはまる名前を探す。見つからなければ null */
export function matchLine<T>(line: string, entries: VocabEntry<T>[]): LineMatch<T> | null {
  const text = normalize(line)
  if (!text) return null
  let best: LineMatch<T> | null = null
  for (const entry of entries) {
    const len = entry.key.length
    // 行が名前よりずっと短いなら、入っているはずがない
    if (text.length < len - allowedDistance(len)) continue
    const { distance, end } = findApprox(entry.key, text)
    if (distance > allowedDistance(len)) continue
    const score = 1 - distance / len
    // 同じくらい当てはまるなら、長い名前を選ぶ（「攻撃」より「攻撃珠」）
    if (!best || score > best.score || (score === best.score && len > best.entry.key.length)) {
      best = { entry, distance, score, rest: text.slice(end) }
    }
  }
  return best
}
