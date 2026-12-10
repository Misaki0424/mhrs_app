// 読み取った単語を、画面の見た目どおりの「行」に並べ直す。
// OCR は「弱点特効」と、右端の「Lv2」を別々のかたまりとして返すことがあるので、
// 高さがそろっている単語どうしを1行にまとめ、左から順につなぐ。

export interface WordBox {
  text: string
  x0: number
  y0: number
  x1: number
  y1: number
}

export function groupRows(words: WordBox[]): string[] {
  const sorted = words.filter((w) => w.text.trim()).sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2)
  const rows: { cy: number; h: number; words: WordBox[] }[] = []
  for (const w of sorted) {
    const cy = (w.y0 + w.y1) / 2
    const h = Math.max(1, w.y1 - w.y0)
    // 縦の真ん中が、行の高さの半分以内にあれば同じ行
    const row = rows.find((r) => Math.abs(r.cy - cy) < Math.max(r.h, h) * 0.5)
    if (row) {
      row.words.push(w)
      row.cy = (row.cy * (row.words.length - 1) + cy) / row.words.length
      row.h = Math.max(row.h, h)
    } else {
      rows.push({ cy, h, words: [w] })
    }
  }
  return rows
    .sort((a, b) => a.cy - b.cy)
    .map((r) =>
      r.words
        .sort((a, b) => a.x0 - b.x0)
        .map((w) => w.text.trim())
        .join(' '),
    )
}
