<script setup lang="ts">
// 読み取りのお試し：Switch の画面をスマホのカメラで直接映して、護石・珠・名前を読む。
// 画像も読んだ文字も、どこにも送らない・残さない（「この画像を保存」を押した時だけ、自分のスマホに保存）。
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { PageHeader, SectionTitle, UiBadge, UiButton, UiCard, UiSegmented } from '@/components/ui'
import { closeOcr, getOcr, readLines, type ReadMode } from '@/lib/scan/ocr'
import { frameToSource, prepare, type InvertMode } from '@/lib/scan/image'
import { parseCharm, parseDecoList, Settler, type CharmRead, type DecoRead } from '@/lib/scan/parse'
import { matchLine } from '@/lib/scan/text'
import { charmSkillVocab, decoVocab, nameVocab, NAME_KIND_LABEL, type NameKind } from '@/lib/scan/vocab'

type Mode = 'charm' | 'deco' | 'name'
const mode = ref<Mode>('charm')
const modeOptions: { value: Mode; label: string }[] = [
  { value: 'charm', label: '護石' },
  { value: 'deco', label: '珠の一覧' },
  { value: 'name', label: '名前' },
]
const MODE_HINT: Record<Mode, string> = {
  charm: '護石の詳細（スキル・Lv・スロットが出ている画面）を枠に合わせてください。',
  deco: '装飾品の一覧（名前と個数が並んだ画面）を枠に合わせてください。',
  name: '素材やスキルの名前が出ている画面を枠に合わせてください。',
}

// 細かい設定（実物で試しながら、どれがよく読めるか比べる用）
const readMode = ref<ReadMode>('sparse')
const invert = ref<InvertMode>('auto')
const binarize = ref(false)
const careful = ref(true)
watch(mode, (m) => {
  readMode.value = m === 'deco' ? 'block' : 'sparse'
  resetResults()
})

const charmSkills = charmSkillVocab()
const decos = decoVocab()
const names = nameVocab()

// ── カメラ ──
const video = ref<HTMLVideoElement | null>(null)
const frame = ref<HTMLDivElement | null>(null)
const preview = ref<HTMLCanvasElement | null>(null)
const stream = shallowRef<MediaStream | null>(null)
const running = ref(false)
const error = ref('')

async function startCamera() {
  error.value = ''
  if (!navigator.mediaDevices?.getUserMedia) {
    error.value = 'このブラウザではカメラが使えません（https のページで開いているか確かめてください）'
    return
  }
  try {
    stream.value = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    })
    video.value!.srcObject = stream.value
    await video.value!.play()
    running.value = true
    void prepareOcr()
    void loop()
  } catch (e) {
    error.value =
      e instanceof DOMException && e.name === 'NotAllowedError'
        ? 'カメラの使用が許可されていません。ブラウザの設定でカメラを許可してください'
        : 'カメラを起動できませんでした'
  }
}

function stopCamera() {
  running.value = false
  stream.value?.getTracks().forEach((t) => t.stop())
  stream.value = null
}

// ── 読み取り ──
const ocrReady = ref(false)
const ocrProgress = ref('')
async function prepareOcr() {
  if (ocrReady.value) return
  ocrProgress.value = '読み取りの準備中…'
  try {
    await getOcr((ratio, status) => {
      if (status.includes('loading')) ocrProgress.value = `読み取りの準備中… ${Math.round(ratio * 100)}%`
    })
    ocrReady.value = true
    ocrProgress.value = ''
  } catch {
    ocrProgress.value = ''
    error.value = '読み取りの準備に失敗しました。通信のよい所でもう一度開いてください'
  }
}

const rawLines = ref<string[]>([])
const lastMs = ref(0)
const settler = new Settler(3)
const streak = ref(0)
const settled = ref(false)
const charm = ref<CharmRead | null>(null)
const decoRows = ref<DecoRead[]>([])
const nameHits = ref<{ label: string; kind: NameKind; score: number }[]>([])

function resetResults() {
  settler.reset()
  streak.value = 0
  settled.value = false
  charm.value = null
  decoRows.value = []
  nameHits.value = []
  rawLines.value = []
}

/** 読んだ行を、いまのモードに合わせて解釈する。「何回か続けて同じ」を見るためのキーも返す */
function interpret(lines: string[]): string {
  rawLines.value = lines
  if (mode.value === 'charm') {
    const r = parseCharm(lines, charmSkills)
    charm.value = r
    return r.skills.length ? JSON.stringify([r.skills.map((s) => [s.skillId, s.level]), r.slots]) : ''
  }
  if (mode.value === 'deco') {
    decoRows.value = parseDecoList(lines, decos)
    return decoRows.value.map((d) => `${d.decoId}:${d.count}`).join(',')
  }
  const hits = new Map<string, { label: string; kind: NameKind; score: number }>()
  for (const line of lines) {
    const h = matchLine(line, names)
    if (h && !hits.has(h.entry.label)) hits.set(h.entry.label, { label: h.entry.label, kind: h.entry.value.kind, score: h.score })
  }
  nameHits.value = [...hits.values()]
  return nameHits.value.map((h) => h.label).join(',')
}

async function readOnce(source: CanvasImageSource, crop: { x: number; y: number; w: number; h: number }) {
  const started = performance.now()
  const canvas = prepare(source, crop, invert.value, preview.value ?? undefined, binarize.value)
  const lines = await readLines(canvas, readMode.value, careful.value)
  lastMs.value = Math.round(performance.now() - started)
  const key = interpret(lines)
  const ok = settler.push(key)
  streak.value = key ? settler.streak : 0
  if (ok) settled.value = true
  else if (!key) settled.value = false
}

async function loop() {
  while (running.value) {
    if (ocrReady.value && video.value && frame.value && video.value.videoWidth > 0 && !settledPause.value) {
      const crop = frameToSource(
        frame.value.getBoundingClientRect(),
        video.value.getBoundingClientRect(),
        video.value.videoWidth,
        video.value.videoHeight,
      )
      try {
        await readOnce(video.value, crop)
      } catch {
        error.value = '読み取りでエラーが出ました'
      }
    }
    await new Promise((r) => setTimeout(r, 250))
  }
}

/** 確定したら、登録するか次へ進むまで読み取りを止めて、表示を固める */
const settledPause = computed(() => settled.value && mode.value !== 'name')

// ── 写真から（カメラが使えない時・同じ画像で何度も試したい時） ──
async function onPhoto(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!file) return
  error.value = ''
  await prepareOcr()
  if (!ocrReady.value) return
  const bmp = await createImageBitmap(file)
  resetResults()
  try {
    await readOnce(bmp, { x: 0, y: 0, w: bmp.width, h: bmp.height })
  } finally {
    bmp.close()
  }
}

// ── 読んだ結果を直す・登録する（お試しなので、この画面の中だけ） ──
function levelOptions(skillId: string): number[] {
  const max = charmSkills.find((s) => s.value.id === skillId)?.value.maxLevel ?? 1
  return Array.from({ length: max }, (_, i) => i + 1)
}
const SLOT_PRESETS = [
  [0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1], [2, 0, 0], [2, 1, 0], [2, 1, 1], [2, 2, 0], [2, 2, 1],
  [3, 0, 0], [3, 1, 0], [3, 1, 1], [3, 2, 0], [3, 2, 1], [3, 3, 0], [4, 0, 0], [4, 1, 0], [4, 1, 1], [4, 2, 0],
]
const slotLabel = (s: number[]) => s.map((n) => (n ? String(n) : 'ー')).join('-')

const registered = ref<string[]>([])
function register() {
  if (mode.value === 'charm' && charm.value) {
    const c = charm.value
    registered.value.unshift(
      `護石：${c.skills.map((s) => `${s.name} Lv${s.level ?? '?'}`).join(' / ')}　スロット ${c.slots ? slotLabel(c.slots) : '?'}`,
    )
  } else if (mode.value === 'deco') {
    registered.value.unshift(`珠：${decoRows.value.map((d) => `${d.name}×${d.count ?? '?'}`).join('、')}`)
  }
  next()
}
function next() {
  resetResults()
}

/** 調整用：整えたあとの画像と読んだ文字を、自分のスマホに保存する */
function saveDebug() {
  const c = preview.value
  if (!c) return
  const a = document.createElement('a')
  a.href = c.toDataURL('image/png')
  a.download = `scan-${mode.value}-${Date.now()}.png`
  a.click()
}

const canRegister = computed(
  () => (mode.value === 'charm' && !!charm.value?.skills.length) || (mode.value === 'deco' && decoRows.value.length > 0),
)

onBeforeUnmount(() => {
  stopCamera()
  void closeOcr()
})
</script>

<template>
  <PageHeader title="読み取りのお試し" />
  <main class="body">
    <p class="sub">
      Switch の画面をスマホのカメラで映すと、書いてある名前を読み取ります。お試し版なので、読んだ内容はこの画面の中だけで、どこにも保存しません。カメラの映像もスマホの外には送りません。
    </p>

    <UiSegmented v-model="mode" :options="modeOptions" label="読み取るもの" />
    <p class="hint">{{ MODE_HINT[mode] }}</p>

    <div class="camera" :class="{ on: running }">
      <video ref="video" playsinline muted />
      <div ref="frame" class="frame" :class="{ settled }" aria-hidden="true" />
      <div v-if="!running" class="camera-off">
        <UiButton variant="primary" size="lg" @click="startCamera">カメラを使う</UiButton>
        <label class="photo">
          写真で試す
          <input type="file" accept="image/*" @change="onPhoto" />
        </label>
      </div>
    </div>

    <div class="controls">
      <UiButton v-if="running" @click="stopCamera">カメラを止める</UiButton>
      <span v-if="ocrProgress" class="sub" role="status">{{ ocrProgress }}</span>
      <span v-else-if="lastMs" class="sub">1回 {{ (lastMs / 1000).toFixed(1) }} 秒</span>
      <span v-if="running && mode !== 'name'" class="dots" :aria-label="`${streak}回続けて同じ`">
        <i v-for="n in 3" :key="n" :class="{ on: n <= streak }" />
        <span class="sub">{{ settled ? '確定' : 'そろうと確定' }}</span>
      </span>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <!-- 読んだ結果 -->
    <section class="group">
      <SectionTitle><template #title>読んだ結果</template></SectionTitle>

      <UiCard v-if="mode === 'charm'" pad="sm">
        <p v-if="!charm?.skills.length" class="sub">まだスキルが見つかっていません</p>
        <template v-else>
          <div v-for="s in charm.skills" :key="s.skillId" class="row">
            <strong>{{ s.name }}</strong>
            <select v-model.number="s.level" class="input small" :aria-label="`${s.name} のLv`">
              <option :value="null" disabled>Lv ?</option>
              <option v-for="lv in levelOptions(s.skillId)" :key="lv" :value="lv">Lv{{ lv }}</option>
            </select>
            <UiBadge v-if="s.score < 1" variant="info">似た名前から推測</UiBadge>
          </div>
          <div class="row">
            <span>スロット</span>
            <select v-model="charm.slots" class="input small" aria-label="スロット">
              <option :value="null" disabled>読めませんでした</option>
              <option v-for="p in SLOT_PRESETS" :key="slotLabel(p)" :value="p">{{ slotLabel(p) }}</option>
            </select>
          </div>
        </template>
      </UiCard>

      <UiCard v-else-if="mode === 'deco'" pad="sm">
        <p v-if="!decoRows.length" class="sub">まだ珠が見つかっていません</p>
        <div v-for="d in decoRows" :key="d.decoId" class="row">
          <strong>{{ d.name }}</strong>
          <input v-model.number="d.count" class="input small" type="number" min="0" max="999" :aria-label="`${d.name} の個数`" />
          <UiBadge v-if="d.score < 1" variant="info">似た名前から推測</UiBadge>
        </div>
      </UiCard>

      <UiCard v-else pad="sm">
        <p v-if="!nameHits.length" class="sub">まだ名前が見つかっていません</p>
        <div v-for="h in nameHits" :key="h.label" class="row">
          <UiBadge variant="neutral">{{ NAME_KIND_LABEL[h.kind] }}</UiBadge>
          <strong>{{ h.label }}</strong>
          <UiBadge v-if="h.score < 1" variant="info">似た名前から推測</UiBadge>
        </div>
      </UiCard>

      <div v-if="mode !== 'name'" class="controls">
        <UiButton variant="primary" :disabled="!canRegister" @click="register">これで登録（お試し）</UiButton>
        <UiButton variant="ghost" @click="next">読み直す</UiButton>
      </div>
    </section>

    <section v-if="registered.length" class="group">
      <SectionTitle><template #title>登録したもの（この画面を閉じると消えます）</template></SectionTitle>
      <ul class="list">
        <li v-for="(r, i) in registered" :key="i">{{ r }}</li>
      </ul>
    </section>

    <!-- 調整用 -->
    <details class="group">
      <summary>くわしく（うまく読めない時の調整用）</summary>
      <div class="settings">
        <label>読み方
          <select v-model="readMode" class="input small">
            <option value="sparse">文字がばらばらの画面</option>
            <option value="block">行がそろった画面</option>
          </select>
        </label>
        <label>白黒反転
          <select v-model="invert" class="input small">
            <option value="auto">自動</option>
            <option value="on">する</option>
            <option value="off">しない</option>
          </select>
        </label>
        <label><input v-model="careful" type="checkbox" /> 1行ずつ大きくして読み直す（ていねい・少し遅い）</label>
        <label><input v-model="binarize" type="checkbox" /> 白と黒の2色にする</label>
      </div>
      <p class="sub">読み取りに使った画像（枠の中を白黒にしたもの）</p>
      <canvas ref="preview" class="preview" />
      <div><UiButton size="sm" @click="saveDebug">この画像を保存</UiButton></div>
      <p class="sub">読めた文字（そのまま）</p>
      <pre class="raw">{{ rawLines.join('\n') || '（まだ何も読めていません）' }}</pre>
    </details>
  </main>
</template>

<style scoped>
.body { flex: 1; overflow-y: auto; padding: 24px var(--gutter) 48px; display: flex; flex-direction: column; gap: var(--sp-item); max-width: 720px; }
.group { display: flex; flex-direction: column; gap: var(--sp-item); margin-top: var(--sp-item); }
.sub { margin: 0; font-size: 12px; color: var(--text-sub); }
.hint { margin: 0; font-size: 13px; color: var(--text-2); }
.error { margin: 0; color: var(--danger-text); font-size: 13px; }

.camera { position: relative; width: 100%; aspect-ratio: 4 / 3; background: #1d2230; border-radius: var(--radius-m); overflow: hidden; }
.camera video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
/* Switch の画面（16:9）を合わせる枠。枠の外は暗くする */
.frame {
  position: absolute; left: 4%; right: 4%; top: 50%; transform: translateY(-50%); aspect-ratio: 16 / 9;
  border: 3px solid var(--accent); border-radius: 6px; box-shadow: 0 0 0 999px rgba(10, 14, 22, 0.45); pointer-events: none;
}
.frame.settled { border-color: var(--success); }
.camera:not(.on) .frame { display: none; }
.camera-off { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--sp-item); }
.photo { color: #e9edf5; font-size: 13px; text-decoration: underline; cursor: pointer; }
.photo input { display: none; }

.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.dots { display: inline-flex; align-items: center; gap: 4px; }
.dots i { width: 10px; height: 10px; border-radius: 50%; background: var(--border-strong); }
.dots i.on { background: var(--success); }

.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 4px 0; }
.input.small { width: auto; min-width: 88px; height: 36px; padding: 0 8px; }
.list { margin: 0; padding-left: 1.2em; font-size: 13px; display: flex; flex-direction: column; gap: var(--sp-line); }

summary { cursor: pointer; font-size: 13px; color: var(--text-sub); }
.settings { display: flex; flex-wrap: wrap; gap: 12px; font-size: 13px; }
.settings label { display: flex; align-items: center; gap: 6px; }
.preview { width: 100%; max-height: 240px; object-fit: contain; background: #fff; border: 1px solid var(--border); border-radius: var(--radius-s); }
.raw { margin: 0; padding: 12px; background: var(--surface-2); border-radius: var(--radius-s); font-size: 12px; white-space: pre-wrap; max-height: 240px; overflow: auto; }
</style>
