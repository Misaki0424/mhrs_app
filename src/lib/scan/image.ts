// カメラの映像から、枠の中だけを切り出して、読みやすく整える。

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export type InvertMode = 'auto' | 'on' | 'off'

/**
 * 切り出して、白黒にして、明るさの幅を広げる。
 * ゲームの文字は「暗い背景に明るい字」が多いので、暗い画像は白黒を反転して「白い紙に黒い字」にする（OCR はそのほうが得意）。
 */
export function prepare(
  source: CanvasImageSource,
  crop: Rect,
  invert: InvertMode,
  out: HTMLCanvasElement = document.createElement('canvas'),
  binarize = true,
): HTMLCanvasElement {
  // 文字が小さすぎると読めないので、横 1600px くらいまで広げる（大きすぎると遅い）
  const scale = Math.min(2.5, 1600 / crop.w)
  out.width = Math.round(crop.w * scale)
  out.height = Math.round(crop.h * scale)
  const ctx = out.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  // 少しぼかして、テレビを撮った時のシマ模様（モアレ）を弱める
  ctx.filter = 'blur(0.7px)'
  ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height)
  ctx.filter = 'none'

  const img = ctx.getImageData(0, 0, out.width, out.height)
  const px = img.data
  const gray = new Uint8ClampedArray(px.length / 4)
  const hist = new Uint32Array(256)
  let sum = 0
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = (px[i]! * 299 + px[i + 1]! * 587 + px[i + 2]! * 114) / 1000
    gray[j] = g
    hist[gray[j]!]!++
    sum += g
  }
  const flip = invert === 'on' || (invert === 'auto' && sum / gray.length < 110)
  // いちばん暗い0.2%といちばん明るい0.2%を、黒と白にそろえる（文字は画面のほんの少しなので、削りすぎると字が太ってつぶれる）
  const lo = percentile(hist, gray.length, 0.002)
  const hi = Math.max(lo + 1, percentile(hist, gray.length, 0.998))
  const stretched = new Uint8ClampedArray(gray.length)
  const hist2 = new Uint32Array(256)
  for (let j = 0; j < gray.length; j++) {
    let v = ((gray[j]! - lo) * 255) / (hi - lo)
    if (flip) v = 255 - v
    stretched[j] = v
    hist2[stretched[j]!]!++
  }
  // 白と黒の2色にする（背景のシマ模様やざらつき・明るさのムラが消えて、文字だけが残る）
  const bin = binarize ? localThreshold(stretched, out.width, out.height, splitGap(hist2, gray.length)) : stretched
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    px[i] = px[i + 1] = px[i + 2] = bin[j]!
  }
  ctx.putImageData(img, 0, 0)
  return out
}

/** 背景（真ん中の明るさ）と、いちばん濃い1%のまん中。文字が少ない画面でも背景のざらつきを拾わない */
export function splitLevel(hist: ArrayLike<number>, total: number): number {
  const bg = percentileOf(hist, total, 0.5)
  const ink = percentileOf(hist, total, 0.01)
  return (bg + ink) / 2
}

/** 文字とみなす「まわりより暗い度合い」。背景と文字の明るさの差の 3 割 */
export function splitGap(hist: ArrayLike<number>, total: number): number {
  const bg = percentileOf(hist, total, 0.5)
  const ink = percentileOf(hist, total, 0.01)
  return Math.max(12, (bg - ink) * 0.3)
}

/**
 * まわり（一辺 size 画素の四角）の平均より gap 以上暗い画素だけを黒にする。
 * 画面の場所ごとの明るさのムラや、細かいシマ模様（どこでも同じくらいの明暗）は白になる。
 */
export function localThreshold(v: ArrayLike<number>, w: number, h: number, gap: number, size = 41): Uint8ClampedArray {
  // 足し算の表（integral image）で、四角の平均を速く出す
  const W = w + 1
  const sum = new Float64Array(W * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += v[y * w + x]!
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1]! + row
    }
  }
  const r = size >> 1
  const out = new Uint8ClampedArray(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(w, x + r + 1)
      const area = (x1 - x0) * (y1 - y0)
      const mean = (sum[y1 * W + x1]! - sum[y0 * W + x1]! - sum[y1 * W + x0]! + sum[y0 * W + x0]!) / area
      out[y * w + x] = v[y * w + x]! < mean - gap ? 0 : 255
    }
  }
  return out
}

function percentileOf(hist: ArrayLike<number>, total: number, p: number): number {
  let acc = 0
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!
    if (acc >= total * p) return v
  }
  return 255
}

/** 白と黒の境目を、明るさの分布から自動で決める（大津の方法） */
export function otsu(hist: ArrayLike<number>, total: number): number {
  let sumAll = 0
  for (let v = 0; v < 256; v++) sumAll += v * hist[v]!
  let sumB = 0
  let wB = 0
  let best = 0
  let th = 127
  for (let v = 0; v < 256; v++) {
    wB += hist[v]!
    if (wB === 0) continue
    const wF = total - wB
    if (wF === 0) break
    sumB += v * hist[v]!
    const mB = sumB / wB
    const mF = (sumAll - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) {
      best = between
      th = v
    }
  }
  return th
}

function percentile(hist: Uint32Array, total: number, p: number): number {
  const target = total * p
  let acc = 0
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!
    if (acc >= target) return v
  }
  return 255
}

/**
 * 画面に出している枠（CSS の位置）を、映像の本当の画素の位置に直す。
 * 映像は object-fit: contain で、ゆがめずに全体を表示している前提。
 */
export function frameToSource(frame: DOMRect, video: DOMRect, srcW: number, srcH: number): Rect {
  const s = Math.min(video.width / srcW, video.height / srcH)
  const offX = (video.width - srcW * s) / 2
  const offY = (video.height - srcH * s) / 2
  const x = Math.max(0, (frame.left - video.left - offX) / s)
  const y = Math.max(0, (frame.top - video.top - offY) / s)
  return {
    x,
    y,
    w: Math.min(srcW - x, frame.width / s),
    h: Math.min(srcH - y, frame.height / s),
  }
}
