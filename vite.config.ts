import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname } from 'node:path'

/**
 * 文字の読み取り（tesseract.js）に使うファイルを public/ocr/ に置く。
 * 外のサイト（CDN）から取らず、このアプリと同じ場所から配るため。public/ocr は git に入れない。
 */
function ocrAssets(): Plugin {
  const files: [string, string][] = [
    ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
    ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'core/tesseract-core-lstm.wasm.js'],
    ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'core/tesseract-core-simd-lstm.wasm.js'],
    ['tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'core/tesseract-core-relaxedsimd-lstm.wasm.js'],
    // 日本語の読み取りデータ（軽くて速い版、約2MB）
    ['@tesseract.js-data/jpn/4.0.0_best_int/jpn.traineddata.gz', 'lang/jpn.traineddata.gz'],
  ]
  return {
    name: 'ocr-assets',
    buildStart() {
      for (const [from, to] of files) {
        const src = fileURLToPath(new URL(`./node_modules/${from}`, import.meta.url))
        const dest = fileURLToPath(new URL(`./public/ocr/${to}`, import.meta.url))
        if (existsSync(dest) && statSync(dest).size === statSync(src).size) continue
        mkdirSync(dirname(dest), { recursive: true })
        copyFileSync(src, dest)
      }
    },
  }
}

export default defineConfig({
  plugins: [ocrAssets(), vue()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
})
