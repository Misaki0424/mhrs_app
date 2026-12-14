import { expect, it } from 'vitest'
import index from '../src/data/generated/search-index.json'
import armor from '../src/data/generated/armor.json'
import quests from '../src/data/generated/quests.json'
import gathering from '../src/data/generated/gathering.json'
import weapons from '../src/data/generated/weapons.json'
import type { ArmorSeries, GatheringMap, Quest, SearchRow, Weapon } from '../src/data/types'
import { pageOf } from '../src/lib/history'

it('検索に出るものは、どれも詳しいページがある', () => {
  for (const [kind, id] of index as SearchRow[]) expect(pageOf(kind, id)).toMatch(/^\/[a-z]+\/.+/)
})

it('検索の ID でページのデータが見つかる（防具はシリーズ、クエストは番号、マップは ID）', () => {
  const rows = index as SearchRow[]
  const series = new Set((armor as ArmorSeries[]).map((s) => String(s.id)))
  const qs = new Set((quests as Quest[]).map((q) => String(q.no)))
  const maps = new Set((gathering as GatheringMap[]).map((m) => String(m.mapId)))
  const ws = new Set((weapons as Weapon[]).map((w) => w.id))
  for (const [kind, id] of rows) {
    if (kind === 'armor') expect(series.has(id)).toBe(true)
    if (kind === 'quest') expect(qs.has(id)).toBe(true)
    if (kind === 'map') expect(maps.has(id)).toBe(true)
    if (kind === 'weapon') expect(ws.has(id)).toBe(true)
  }
})
