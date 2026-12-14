// 最近見たもの・お気に入り（スマホの中だけに保存）
import { ref } from 'vue'
import type { SearchKind } from '../data/types'

export interface Visited {
  kind: SearchKind
  id: string
  name: string
}

const RECENT_KEY = 'mhrs:recent'
const FAV_KEY = 'mhrs:favorites'
const RECENT_MAX = 20

function read(key: string): Visited[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string') : []
  } catch {
    return []
  }
}
function save(key: string, list: Visited[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    // 保存できなくても画面は使える
  }
}

export const recent = ref<Visited[]>(typeof localStorage === 'undefined' ? [] : read(RECENT_KEY))
export const favorites = ref<Visited[]>(typeof localStorage === 'undefined' ? [] : read(FAV_KEY))

const same = (a: Visited, b: Visited) => a.kind === b.kind && a.id === b.id

export function addRecent(v: Visited) {
  recent.value = [v, ...recent.value.filter((x) => !same(x, v))].slice(0, RECENT_MAX)
  save(RECENT_KEY, recent.value)
}
export function clearRecent() {
  recent.value = []
  save(RECENT_KEY, [])
}
export function isFavorite(v: Visited): boolean {
  return favorites.value.some((x) => same(x, v))
}
export function toggleFavorite(v: Visited) {
  favorites.value = isFavorite(v) ? favorites.value.filter((x) => !same(x, v)) : [v, ...favorites.value]
  save(FAV_KEY, favorites.value)
}

const PAGE_PATH: Record<SearchKind, string> = {
  monster: 'monster', item: 'item', skill: 'skill', deco: 'deco', armor: 'armor', weapon: 'weapon', quest: 'quest', map: 'map',
}
/** その種類の詳しいページの場所 */
export function pageOf(kind: SearchKind, id: string): string | null {
  return PAGE_PATH[kind] ? `/${PAGE_PATH[kind]}/${encodeURIComponent(id)}` : null
}
