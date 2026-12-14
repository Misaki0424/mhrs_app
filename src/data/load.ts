// ゲームデータの読み込み。大きいファイルは、その画面を開いた時に1回だけ読む（2回目からは同じものを使う）
import type { ArmorSeries, Decoration, GatheringMap, Item, Monster, Quest, RampageSkill, SearchRow, Skill, SkillAlchemy, Weapon } from './types'

function once<T>(load: () => Promise<{ default: unknown }>): () => Promise<T> {
  let p: Promise<T> | null = null
  return () => (p ??= load().then((m) => m.default as T))
}

export const loadSearchIndex = once<SearchRow[]>(() => import('./generated/search-index.json'))
export const loadMonsters = once<Monster[]>(() => import('./generated/monsters.json'))
export const loadItems = once<Item[]>(() => import('./generated/items.json'))
export const loadSkills = once<Skill[]>(() => import('./generated/skills.json'))
export const loadDecorations = once<Decoration[]>(() => import('./generated/decorations.json'))
export const loadArmor = once<ArmorSeries[]>(() => import('./generated/armor.json'))
export const loadWeapons = once<Weapon[]>(() => import('./generated/weapons.json'))
export const loadQuests = once<Quest[]>(() => import('./generated/quests.json'))
export const loadGathering = once<GatheringMap[]>(() => import('./generated/gathering.json'))
export const loadAlchemy = once<SkillAlchemy[]>(() => import('./generated/alchemy.json'))
export const loadRampageSkills = once<RampageSkill[]>(() => import('./generated/rampage-skills.json'))
