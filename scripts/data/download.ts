// MHRice のデータ（mhrice.json、約120MB）を .cache/ に保存する。初回と、データを作り直したいときだけ使う。
//   node scripts/data/download.ts
// 出どころ：MHRice（https://github.com/wwylele/mhrice）。作者は「使ってよい・できればクレジットを」としている。

import { createWriteStream, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const URL_ = 'http://mhrise.mhrice.info/mhrice.json'
const DIR = join(import.meta.dirname, '..', '..', '.cache')
mkdirSync(DIR, { recursive: true })

const res = await fetch(URL_)
if (!res.ok || !res.body) throw new Error(`取得できませんでした：${res.status}`)
console.log(`取得中…（${res.headers.get('content-length') ?? '?'} バイト、最終更新 ${res.headers.get('last-modified') ?? '?'}）`)
await pipeline(Readable.fromWeb(res.body as never), createWriteStream(join(DIR, 'mhrice.json')))
console.log('保存しました：.cache/mhrice.json')
