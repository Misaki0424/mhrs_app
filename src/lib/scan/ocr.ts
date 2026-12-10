// 文字の読み取り（tesseract.js）。スマホの中だけで動き、画像はどこにも送らない。
// 読み取りのファイルは public/ocr/ から配る（vite.config.ts がコピーする）。
import type { Worker } from 'tesseract.js'
import { groupRows, type WordBox } from './rows'

export type ReadMode = 'block' | 'sparse'

let workerPromise: Promise<Worker> | null = null

/** 読み取りの準備。はじめての時は日本語データ（約2MB）を読み込む。2回目からはスマホに残ったものを使う */
export function getOcr(onProgress?: (ratio: number, status: string) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js')
      const base = `${import.meta.env.BASE_URL}ocr`
      const worker = await createWorker('jpn', 1, {
        workerPath: `${base}/worker.min.js`,
        corePath: `${base}/core`,
        langPath: `${base}/lang`,
        workerBlobURL: false,
        logger: (m) => onProgress?.(m.progress, m.status),
      })
      await worker.setParameters({ preserve_interword_spaces: '1' })
      return worker
    })()
    workerPromise.catch(() => {
      workerPromise = null
    })
  }
  return workerPromise
}

/**
 * 画像（canvas）から文字を読んで、画面の見た目どおりの行にして返す。
 * careful のときは、1回目で見つけた行を1行ずつ切り出し、3倍に広げてから読み直す（小さい字に強いが、遅い）。
 */
export async function readLines(image: HTMLCanvasElement, mode: ReadMode, careful: boolean): Promise<string[]> {
  const worker = await getOcr()
  // block = 表のように行がそろった画面（珠の一覧）、sparse = 文字があちこちにある画面（護石の詳細）
  await worker.setParameters({ tessedit_pageseg_mode: (mode === 'block' ? '6' : '11') as never })
  const { data } = await worker.recognize(image, {}, { text: true, blocks: true })
  const words: WordBox[] = []
  const lines: WordBox[] = []
  for (const b of data.blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines) {
        lines.push({ text: l.text, ...l.bbox })
        for (const w of l.words) words.push({ text: w.text, ...w.bbox })
      }
  if (words.length === 0) {
    return data.text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
  }
  if (!careful) return groupRows(words)

  // 2回目：1行ずつ
  await worker.setParameters({ tessedit_pageseg_mode: '7' as never })
  const heights = lines.map((l) => l.y1 - l.y0).sort((a, b) => a - b)
  const med = heights[heights.length >> 1] ?? 20
  const reread: WordBox[] = []
  const crop = document.createElement('canvas')
  for (const l of lines.slice(0, 40)) {
    const h = l.y1 - l.y0
    if (h < med * 0.5 || h > med * 3) continue
    const pad = Math.round(h * 0.4)
    const x = Math.max(0, l.x0 - pad)
    const y = Math.max(0, l.y0 - pad)
    const w = Math.min(image.width - x, l.x1 - l.x0 + pad * 2)
    const hh = Math.min(image.height - y, h + pad * 2)
    crop.width = w * 3
    crop.height = hh * 3
    const ctx = crop.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.filter = 'blur(1.5px)'
    ctx.drawImage(image, x, y, w, hh, 0, 0, crop.width, crop.height)
    ctx.filter = 'none'
    const r = await worker.recognize(crop)
    const text = r.data.text.trim()
    if (text) reread.push({ ...l, text })
  }
  return groupRows(reread.length ? reread : words)
}

export async function closeOcr() {
  const p = workerPromise
  workerPromise = null
  if (p) await (await p).terminate()
}
