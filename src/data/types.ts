// ゲームデータ（src/data/generated/*.json）の形。scripts/data/build.ts が作り、画面が読む。
// ID は文字列：アイテム i2011、スキル s0 / m35（m はサンブレイク追加）、装飾品 d11 / md59、防具 head-0、モンスター 002_00

export type Rank = 'low' | 'high' | 'master'
export type ArmorPart = 'head' | 'chest' | 'arm' | 'waist' | 'leg'
export const ARMOR_PARTS: ArmorPart[] = ['head', 'chest', 'arm', 'waist', 'leg']
export const ARMOR_PART_LABEL: Record<ArmorPart, string> = { head: '頭', chest: '胴', arm: '腕', waist: '腰', leg: '脚' }
export const RANK_LABEL: Record<Rank, string> = { low: '下位', high: '上位', master: 'マスター' }

/** 必要な素材。category はアイテムではなく「鉱石MR素材 ○pt」のような種類の指定 */
export interface Material {
  itemId?: string
  category?: string
  num: number
}

export interface DataMeta {
  source: string
  sourceUrl: string
  license: string
  gameVersion: string
  sourceUpdatedAt: string
  builtAt: string
}

export interface Item {
  id: string
  name: string
  rare: number
  type: string
  /** 素材の種類（「鉱石MR素材」など）と、その素材が何ポイント分になるか */
  categories: string[]
  categoryPoint: number
}

export interface Skill {
  id: string
  name: string
  explain: string
  maxLevel: number
  /** levels[0] が Lv1 の説明 */
  levels: string[]
  decoIds: string[]
}

export interface Decoration {
  id: string
  name: string
  slotLv: number
  rare: number
  skillId: string
  skillLv: number
  materials: Material[]
}

export interface ArmorPiece {
  id: string
  part: ArmorPart
  name: string
  rare: number
  def: number
  /** 火・水・氷・雷・龍 */
  res: [number, number, number, number, number]
  /** スロットのLv（大きい順）。例 [4, 1] */
  slots: number[]
  skills: { skillId: string; lv: number }[]
  materials: Material[]
}

export interface ArmorSeries {
  id: number
  name: string
  rank: Rank
  pieces: ArmorPiece[]
}

/** 肉質：切断・打撃・弾・火・水・雷・氷・龍・気絶 */
export interface Hitzone {
  part: string
  phase: number
  slash: number
  impact: number
  shot: number
  fire: number
  water: number
  thunder: number
  ice: number
  dragon: number
  stun: number
}

export type ConditionKey = 'poison' | 'sleep' | 'paralyze' | 'blast' | 'stun' | 'stamina' | 'flash' | 'fire' | 'water' | 'ice' | 'thunder'
export const CONDITION_LABEL: Record<ConditionKey, string> = {
  poison: '毒', sleep: '睡眠', paralyze: '麻痺', blast: '爆破', stun: '気絶', stamina: '減気',
  flash: '閃光', fire: '火やられ', water: '水やられ', ice: '氷やられ', thunder: '雷やられ',
}
/** 状態異常の耐性値：はじめ → 1回ごとに増える量 → 上限。小さいほど効きやすい */
export interface Condition {
  base: number
  add: number
  max: number
}

export interface RewardEntry {
  itemId: string
  num: number
  /** 確率（%） */
  prob: number
}
export interface RewardTable {
  /** 例：「本体の剥ぎ取り」「頭部の破壊」 */
  label: string
  entries: RewardEntry[]
}

/** 傀異討究のLv帯ごとの報酬 */
export interface AnomalyReward {
  lvMin: number
  lvMax: number
  special: boolean
  /** 剥ぎ取り・部位破壊で出る傀異化素材と確率 */
  carve: RewardEntry | null
  /** クエスト報酬（基本＋追加の表） */
  tables: RewardTable[]
}

export interface Monster {
  id: string
  name: string
  alias: string | null
  species: string | null
  large: boolean
  hitzones: Hitzone[]
  conditions: Partial<Record<ConditionKey, Condition>>
  rewards: Partial<Record<Rank, RewardTable[]>>
  anomaly: AnomalyReward[]
}
