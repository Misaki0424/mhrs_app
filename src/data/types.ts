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
  /** 攻撃でしてくる状態異常（攻撃データの数が多い順）。count はおおよその多さの目安 */
  inflicts: { kind: InflictKind; count: number }[]
  /** 属性のある攻撃（数が多い順） */
  attackElements: { element: AttackElement; count: number }[]
}

/** モンスターの攻撃の属性 */
export type AttackElement = 'fire' | 'water' | 'thunder' | 'ice' | 'dragon'

/** モンスターがしてくる状態異常 */
export type InflictKind =
  | 'fire' | 'water' | 'thunder' | 'ice' | 'dragon'
  | 'poison' | 'noxious' | 'paralyze' | 'sleep' | 'bleed' | 'blast' | 'hellfire' | 'frenzy' | 'bubble' | 'defdown' | 'resdown'
export const INFLICT_LABEL: Record<InflictKind, string> = {
  fire: '火やられ', water: '水やられ', thunder: '雷やられ', ice: '氷やられ', dragon: '龍やられ',
  poison: '毒', noxious: '猛毒', paralyze: '麻痺', sleep: '睡眠', bleed: '出血', blast: '爆破やられ',
  hellfire: '鬼火やられ', frenzy: '狂竜ウイルス', bubble: '泡やられ', defdown: '防御力ダウン', resdown: '耐性ダウン',
}
/** その状態異常に合う耐性スキル（ないものは空） */
export const INFLICT_SKILLS: Record<InflictKind, string[]> = {
  fire: ['s71', 's66'], water: ['s71', 's67'], thunder: ['s71', 's69'], ice: ['s71', 's68'], dragon: ['s71', 's70'],
  poison: ['s72'], noxious: ['s72'], paralyze: ['s73'], sleep: ['s74'], bleed: [], blast: ['s77'],
  hellfire: [], frenzy: [], bubble: [], defdown: [], resdown: [],
}

/** 検索用の名前の一覧（search-index.json）の1行：[種類, ID, 名前, 読み（カタカナ）] */
export type SearchKind = 'monster' | 'item' | 'skill' | 'deco' | 'armor' | 'weapon' | 'quest' | 'map'
export type SearchRow = [kind: SearchKind, id: string, name: string, reading: string]

// ---------------------------------------------------------------- 武器
export type WeaponType =
  | 'GreatSword' | 'LongSword' | 'ShortSword' | 'DualBlades' | 'Hammer' | 'Horn' | 'Lance'
  | 'GunLance' | 'SlashAxe' | 'ChargeAxe' | 'InsectGlaive' | 'LightBowgun' | 'HeavyBowgun' | 'Bow'
export const WEAPON_TYPES: { key: WeaponType; label: string }[] = [
  { key: 'GreatSword', label: '大剣' }, { key: 'LongSword', label: '太刀' }, { key: 'ShortSword', label: '片手剣' },
  { key: 'DualBlades', label: '双剣' }, { key: 'Hammer', label: 'ハンマー' }, { key: 'Horn', label: '狩猟笛' },
  { key: 'Lance', label: 'ランス' }, { key: 'GunLance', label: 'ガンランス' }, { key: 'SlashAxe', label: 'スラッシュアックス' },
  { key: 'ChargeAxe', label: 'チャージアックス' }, { key: 'InsectGlaive', label: '操虫棍' },
  { key: 'LightBowgun', label: 'ライトボウガン' }, { key: 'HeavyBowgun', label: 'ヘビィボウガン' }, { key: 'Bow', label: '弓' },
]
export type ElementType = 'Fire' | 'Water' | 'Thunder' | 'Ice' | 'Dragon' | 'Poison' | 'Sleep' | 'Paralyze' | 'Bomb'
export const ELEMENT_LABEL: Record<ElementType, string> = {
  Fire: '火', Water: '水', Thunder: '雷', Ice: '氷', Dragon: '龍', Poison: '毒', Sleep: '睡眠', Paralyze: '麻痺', Bomb: '爆破',
}

export interface Weapon {
  id: string
  type: WeaponType
  name: string
  rare: number
  atk: number
  /** 会心率（%） */
  crit: number
  def: number
  elements: { type: ElementType; val: number }[]
  slots: number[]
  /** 百竜装飾品のスロット */
  rampageSlots: number[]
  /** 選べる百竜スキル */
  rampageSkillIds: string[]
  /** 切れ味：赤・橙・黄・緑・青・白・紫の長さ。匠で伸びる分は handicraft */
  sharpness: number[] | null
  handicraft: number[] | null
  /** 生産の素材 */
  craft: Material[]
  /** 強化元と、強化の素材 */
  upgradeFrom: string | null
  upgrade: Material[]
}

export interface RampageSkill {
  id: string
  name: string
  explain: string
}
export interface RampageDecoration {
  id: string
  name: string
  slotLv: number
  rare: number
  rampageSkillId: string
  materials: Material[]
}

// ---------------------------------------------------------------- 採取
export interface GatheringPoint {
  popId: number
  /** このマップにある同じ種類の採取ポイントの数 */
  count: number
  loot: Partial<Record<Rank, RewardEntry[]>>
}
export interface GatheringMap {
  mapId: number
  name: string
  points: GatheringPoint[]
}

// ---------------------------------------------------------------- クエスト
export type QuestCategory = 'village' | 'low' | 'high' | 'master'
export const QUEST_CATEGORY_LABEL: Record<QuestCategory, string> = { village: '里', low: '集会所 下位', high: '集会所 上位', master: 'マスター' }
export interface Quest {
  no: number
  name: string
  category: QuestCategory
  /** ★の数 */
  star: number
  /** 特殊許可などの「★7EX」相当 */
  ex: boolean
  types: string[]
  mapId: number
  mapName: string | null
  /** 目的の文（例「リオレウス1頭の狩猟」） */
  goal: string | null
  targetIds: string[]
  monsterIds: string[]
  /** 基本報酬・追加報酬（モンスターの報酬は別：Monster.rewards） */
  rewards: RewardTable[]
}

// ---------------------------------------------------------------- 護石の錬金
export type AlchemyPattern = 'Alchemy1' | 'Alchemy2' | 'Alchemy3' | 'Alchemy4' | 'Alchemy5' | 'AlchemyShinki' | 'AlchemyTensei' | 'AlchemyKyokkou' | 'AlchemyHaki' | 'AlchemyEnkan'
export const ALCHEMY_LABEL: Record<AlchemyPattern, string> = {
  Alchemy1: '水鏡', Alchemy2: '陽炎', Alchemy3: '月虹', Alchemy4: '幽玄', Alchemy5: '輪廻',
  AlchemyShinki: '神気', AlchemyTensei: '転生', AlchemyKyokkou: '旭光', AlchemyHaki: '覇気', AlchemyEnkan: '円環',
}
/** スキルが護石の錬金でどう出るか */
export interface SkillAlchemy {
  skillId: string
  grade: string
  patterns: {
    pattern: AlchemyPattern
    /** そのスキルが選ばれやすさ（重み） */
    pick: number
    /** 1つ目のスキルとして出たときの Lv1〜7 の確率（%） */
    skill1: number[]
    /** 2つ目のスキルとして出たときの Lv1〜7 の確率（%） */
    skill2: number[]
  }[]
}
