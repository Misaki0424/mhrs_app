// mhrice.json から、アプリで使う日本語のデータ（src/data/generated/*.json）を作る。
//   node scripts/data/download.ts   … .cache/mhrice.json を取ってくる（初回だけ・約120MB）
//   node scripts/data/build.ts      … 変換する
// 出どころ：MHRice（https://github.com/wwylele/mhrice, MIT / Apache-2.0）。アプリの中にクレジットを出す。

import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { guidMap, ja, nameMap, pad, pick, tagged, type Raw } from './mhrice-raw.ts'
import type {
  AnomalyReward, ArmorPart, ArmorPiece, ArmorSeries, Condition, ConditionKey, DataMeta, Decoration,
  ElementType, GatheringMap, GatheringPoint, Hitzone, Item, Material, Monster, Quest, QuestCategory,
  RampageDecoration, RampageSkill, Rank, RewardEntry, RewardTable, Skill, SkillAlchemy, AlchemyPattern, Weapon, WeaponType,
  AttackElement,
  InflictKind,
  SearchKind,
  SearchRow,
} from '../../src/data/types.ts'

const ROOT = join(import.meta.dirname, '..', '..')
const SRC = join(ROOT, '.cache', 'mhrice.json')
const OUT = join(ROOT, 'src', 'data', 'generated')

const log: string[] = []
const warn = (s: string) => log.push(s)

console.log('読み込み中…', SRC)
const d: Raw = JSON.parse(readFileSync(SRC, 'utf8'))

// ---------------------------------------------------------------- ID
function itemId(raw: unknown): string | null {
  const t = tagged(raw)
  return t && t[0] === 'Normal' ? `i${t[1]}` : null
}
function skillId(raw: unknown): string | null {
  const t = tagged(raw)
  if (!t) return null
  return t[0] === 'Skill' ? `s${t[1]}` : t[0] === 'MrSkill' ? `m${t[1]}` : null
}
function skillMsgTag(raw: unknown): string | null {
  const t = tagged(raw)
  if (!t) return null
  return t[0] === 'Skill' ? `PlayerSkill_${pad(t[1], 3)}` : t[0] === 'MrSkill' ? `PlayerSkill_${pad(t[1] + 200, 3)}` : null
}
function decoId(raw: unknown): string | null {
  const t = tagged(raw)
  if (!t) return null
  return t[0] === 'Deco' ? `d${t[1]}` : t[0] === 'MrDeco' ? `md${t[1]}` : null
}
function decoMsgTag(raw: unknown): string | null {
  const t = tagged(raw)
  if (!t) return null
  return t[0] === 'Deco' ? `Decorations_${pad(t[1], 3)}` : t[0] === 'MrDeco' ? `Decorations_${pad(t[1] + 200, 4)}` : null
}
const emKey = (em: unknown) => JSON.stringify(em)

// ---------------------------------------------------------------- アイテム
const materialCategoryNames = new Map<string, string>()
for (const e of [...d.material_category_msg.entries, ...d.material_category_msg_mr.entries]) {
  const m = /^ICT_Name_(\d+)$/.exec(e.name)
  const name = ja(e)
  if (m && name) materialCategoryNames.set(m[1]!, name)
}
/** material_category の値（"None" / {"Category": n} など）を名前に */
function categoryName(raw: unknown): string | null {
  const t = tagged(raw)
  if (!t) return null
  // MR の種類は 200 番台の文言
  const n = t[0].startsWith('Mr') ? t[1] + 200 : t[1]
  return materialCategoryNames.get(String(n)) ?? null
}

const itemNames = nameMap(d.items_name_msg_mr, d.items_name_msg)
const items = new Map<string, Item>()
for (const p of d.items.param) {
  const id = itemId(p.id)
  if (!id || items.has(id)) continue
  const n = (tagged(p.id)![1] & 0xffff)
  const name = pick(itemNames, `I_${pad(n, 4)}_Name_MR`, `I_${pad(n, 4)}_Name`)
  if (!name) continue
  items.set(id, {
    id,
    name,
    rare: p.rare,
    type: p.type_,
    categories: (p.material_category as unknown[]).map(categoryName).filter((x): x is string => !!x),
    categoryPoint: p.category_worth ?? 0,
  })
}

function materials(ids: unknown[], nums: number[], category?: unknown, categoryNum?: number): Material[] {
  const out: Material[] = []
  ids.forEach((raw, i) => {
    const id = itemId(raw)
    if (id && nums[i]! > 0) out.push({ itemId: id, num: nums[i]! })
  })
  const c = categoryName(category)
  if (c && categoryNum) out.push({ category: c, num: categoryNum })
  return out
}

// ---------------------------------------------------------------- スキル・装飾品
const skillNames = nameMap(d.player_skill_name_msg_mr, d.player_skill_name_msg)
const skillExplains = nameMap(d.player_skill_explain_msg_mr, d.player_skill_explain_msg)
const skillDetails = nameMap(d.player_skill_detail_msg_mr, d.player_skill_detail_msg)
const skills = new Map<string, Skill>()
for (const p of d.equip_skill.param) {
  const id = skillId(p.id)
  const tag = skillMsgTag(p.id)
  if (!id || !tag) continue
  const name = pick(skillNames, `${tag}_Name_MR`, `${tag}_Name`)
  if (!name) {
    warn(`スキルの名前なし ${id}`)
    continue
  }
  // max_level は 0 始まり（攻撃は 6 = Lv1〜7）。説明のキーも _00_ が Lv1
  const levels: string[] = []
  for (let lv = 0; lv <= p.max_level; lv++) {
    levels.push(pick(skillDetails, `${tag}_${pad(lv, 2)}_Detail_MR`, `${tag}_${pad(lv, 2)}_Detail`) ?? '')
  }
  skills.set(id, {
    id,
    name,
    explain: pick(skillExplains, `${tag}_Explain_MR`, `${tag}_Explain`) ?? '',
    maxLevel: p.max_level + 1,
    levels,
    decoIds: [],
  })
}

const decoNames = nameMap(d.decorations_name_msg, d.decorations_name_msg_mr)
const decoProducts = new Map<string, Raw>()
for (const p of d.decorations_product.param) {
  const id = decoId(p.id)
  if (id) decoProducts.set(id, p)
}
const decorations: Decoration[] = []
for (const p of [...d.decorations.param].sort((a: Raw, b: Raw) => a.sort_id - b.sort_id)) {
  const id = decoId(p.id)
  const tag = decoMsgTag(p.id)
  if (!id || !tag) continue
  const product = decoProducts.get(id)
  if (!product) continue // 16.0.1 の使われていない珠
  const name = pick(decoNames, `${tag}_Name`)
  const sId = skillId(p.skill_id_list[0])
  if (!name || !sId) {
    warn(`装飾品の名前かスキルなし ${id}`)
    continue
  }
  decorations.push({
    id,
    name,
    slotLv: p.decoration_lv,
    rare: p.rare,
    skillId: sId,
    skillLv: p.skill_lv_list[0],
    materials: materials(product.item_id_list, product.item_num_list),
  })
  skills.get(sId)?.decoIds.push(id)
}

// ---------------------------------------------------------------- 防具
const PARTS: [string, ArmorPart][] = [['Head', 'head'], ['Chest', 'chest'], ['Arm', 'arm'], ['Waist', 'waist'], ['Leg', 'leg']]
const armorMsgs: Record<ArmorPart, [Raw, Raw]> = {
  head: [d.armor_head_name_msg, d.armor_head_name_msg_mr],
  chest: [d.armor_chest_name_msg, d.armor_chest_name_msg_mr],
  arm: [d.armor_arm_name_msg, d.armor_arm_name_msg_mr],
  waist: [d.armor_waist_name_msg, d.armor_waist_name_msg_mr],
  leg: [d.armor_leg_name_msg, d.armor_leg_name_msg_mr],
}
// 番号で引く（300 からはサンブレイク側の表）
function byIndex(id: number, base: Raw, mr: Raw): string | null {
  return id < 300 ? ja(base.entries[id]) : ja(mr.entries[id - 300])
}
const rankOf: Record<string, Rank> = { Lower: 'low', Upper: 'high', Master: 'master' }
const series = new Map<number, ArmorSeries & { sort: number }>()
for (const s of d.armor_series.param) {
  if (series.has(s.armor_series)) continue
  const name = byIndex(s.armor_series, d.armor_series_name_msg, d.armor_series_name_msg_mr)
  if (!name) continue
  series.set(s.armor_series, { id: s.armor_series, name, rank: rankOf[s.difficulty_group] ?? 'low', pieces: [], sort: s.index })
}
const armorProducts = new Map<string, Raw>()
for (const p of d.armor_product.param) armorProducts.set(JSON.stringify(p.id), p)

for (const a of d.armor.param) {
  if (!a.is_valid) continue
  const t = tagged(a.pl_armor_id)
  const part = PARTS.find(([k]) => k === t?.[0])?.[1]
  if (!t || !part) continue
  if (a.id_after_ex_change === 'ChangedEx') continue // 見た目違いの重ね着用は省く
  const s = series.get(a.series)
  const [msg, msgMr] = armorMsgs[part]
  const name = byIndex(t[1], msg, msgMr)
  if (!s || !name) continue
  const slots: number[] = []
  ;(a.decorations_num_list as number[]).forEach((count, i) => {
    for (let k = 0; k < count; k++) slots.push(i + 1)
  })
  slots.sort((x, y) => y - x)
  const product = armorProducts.get(JSON.stringify(a.pl_armor_id))
  const piece: ArmorPiece = {
    id: `${part}-${t[1]}`,
    part,
    name,
    rare: a.rare,
    def: a.def_val,
    res: [a.fire_reg_val, a.water_reg_val, a.ice_reg_val, a.thunder_reg_val, a.dragon_reg_val],
    slots,
    skills: (a.skill_list as unknown[])
      .map((raw, i) => ({ skillId: skillId(raw), lv: a.skill_lv_list[i] as number }))
      .filter((x): x is { skillId: string; lv: number } => !!x.skillId && x.lv > 0),
    materials: product ? materials(product.item, product.item_num, product.material_category, product.material_category_num) : [],
  }
  s.pieces.push(piece)
}
const order = new Map(PARTS.map(([, p], i) => [p, i]))
const armor: ArmorSeries[] = [...series.values()]
  .filter((s) => s.pieces.length > 0)
  .sort((a, b) => a.sort - b.sort)
  .map(({ sort: _sort, ...s }) => ({ ...s, pieces: s.pieces.sort((a, b) => order.get(a.part)! - order.get(b.part)!) }))

// ---------------------------------------------------------------- モンスター
const monsterNames = nameMap(d.monster_names, d.monster_names_mr)
const monsterAliases = nameMap(d.monster_aliases, d.monster_aliases_mr)
const hn = nameMap(d.hunter_note_msg)
const hnMr = nameMap(d.hunter_note_msg_mr)
const hnGuid = guidMap(d.hunter_note_msg, d.hunter_note_msg_mr)

const monsterList = new Map<string, Raw>()
for (const m of d.monster_list.data_list) monsterList.set(emKey(m.em_type), m)

// 部位破壊の名前：(モンスター, 部位の種類) → 名前
const brokenPartNames = new Map<string, string>()
for (const p of d.parts_type.params) {
  for (const info of p.text_infos) {
    const name = ja(hnGuid.get(info.text_for_monster_list))
    if (!name) continue
    for (const em of info.enemy_type_list) brokenPartNames.set(`${emKey(em)}|${emKey(p.broken_parts_types)}`, name)
  }
}

const lots = new Map<string, Raw>()
for (const lot of [...d.monster_lot.param, ...d.monster_lot_mr.param]) {
  const rank: Rank | undefined = { Low: 'low', High: 'high', Master: 'master' }[lot.quest_rank as string] as Rank | undefined
  if (rank) lots.set(`${emKey(lot.em_types)}|${rank}`, lot)
}
const rewardLots = new Map<number, Raw>()
for (const t of [...d.reward_id_lot_table.param, ...d.reward_id_lot_table_mr.param]) rewardLots.set(t.id, t)

function entries(ids: unknown[], nums: number[], probs: number[]): RewardEntry[] {
  const out: RewardEntry[] = []
  ids.forEach((raw, i) => {
    const id = itemId(raw)
    if (id && probs[i]! > 0) out.push({ itemId: id, num: nums[i]!, prob: probs[i]! })
  })
  return out
}
function chunks<T>(xs: T[], n: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n))
  return out
}
const POP_LABEL: Record<string, string> = {
  MainBody: '剥ぎ取り（本体）',
  PartsLoss1: '剥ぎ取り（切断した部位）',
  PartsLoss2: '剥ぎ取り（切断した部位2）',
  DropItem: '落とし物',
  DropItem2: '落とし物（その2）',
  DropItem3: '落とし物（その3）',
}
function grouped(types: string[], ids: unknown[], nums: number[], probs: number[]): RewardTable[] {
  const ic = chunks(ids, 10)
  const nc = chunks(nums, 10)
  const pc = chunks(probs, 10)
  return types
    .map((type, i) => ({ label: POP_LABEL[type] ?? type, type, entries: entries(ic[i] ?? [], nc[i] ?? [], pc[i] ?? []) }))
    .filter((t) => t.type !== 'None' && t.entries.length > 0)
    .map(({ label, entries }) => ({ label, entries }))
}
function lotTables(em: unknown, lot: Raw): RewardTable[] {
  const tables: RewardTable[] = []
  const target = entries(lot.target_reward_item_id_list, lot.target_reward_num_list, lot.target_reward_probability_list)
  if (target.length) tables.push({ label: 'クエスト報酬（討伐・捕獲）', entries: target })
  tables.push(...grouped(lot.enemy_reward_type_list, lot.hagitory_reward_item_id_list, lot.hagitory_reward_num_list, lot.hagitory_reward_probability_list))
  const capture = entries(lot.capture_reward_item_id_list, lot.capture_reward_num_list, lot.capture_reward_probability_list)
  if (capture.length) tables.push({ label: '捕獲報酬', entries: capture })
  const ic = chunks(lot.parts_break_reward_item_id_list as unknown[], 10)
  const nc = chunks(lot.parts_break_reward_num_list as number[], 10)
  const pc = chunks(lot.parts_break_reward_probability_list as number[], 10)
  ;(lot.parts_break_list as unknown[]).forEach((part, i) => {
    if (!tagged(part)) return
    const e = entries(ic[i] ?? [], nc[i] ?? [], pc[i] ?? [])
    if (!e.length) return
    const name = brokenPartNames.get(`${emKey(em)}|${emKey(part)}`) ?? '部位'
    const lv = String(lot.parts_break_lv_list[i] ?? '').replace('Lv', '')
    tables.push({ label: `部位破壊：${name}${lv && lv !== '1' ? `（${lv}段階目）` : ''}`, entries: e })
  })
  tables.push(...grouped(lot.drop_reward_type_list, lot.drop_reward_item_id_list, lot.drop_reward_num_list, lot.drop_reward_probability_list))
  return tables
}
function rewardLotTable(id: number, label: string): RewardTable | null {
  if (!id) return null
  const t = rewardLots.get(id)
  if (!t) return null
  const e = entries(t.item_id_list, t.num_list, t.probability_list)
  return e.length ? { label, entries: e } : null
}

const presets: Raw = d.condition_preset
const CONDITIONS: [ConditionKey, string][] = [
  ['poison', 'poison_data'], ['sleep', 'sleep_data'], ['paralyze', 'paralyze_data'], ['blast', 'blast_data'],
  ['stun', 'stun_data'], ['stamina', 'stamina_data'], ['flash', 'flash_data'],
  ['fire', 'fire_data'], ['water', 'water_data'], ['ice', 'ice_data'], ['thunder', 'thunder_data'],
]
const USE_KEY: Record<ConditionKey, string> = {
  poison: 'use_poison', sleep: 'use_sleep', paralyze: 'use_paralyze', blast: 'use_blast', stun: 'use_stun',
  stamina: 'use_stamina', flash: 'use_flash', fire: 'use_fire', water: 'use_water', ice: 'use_ice', thunder: 'use_thunder',
}
function conditions(m: Raw): Monster['conditions'] {
  const out: Monster['conditions'] = {}
  const cd = m.condition_damage_data
  for (const [key, field] of CONDITIONS) {
    if (cd[USE_KEY[key]] !== 'Use') continue
    const own = cd[field]
    // MHRice と同じ：preset_type が共通の表の範囲内なら、そちらの値を使う
    const preset = (presets[field] as Raw[] | undefined)?.[own.preset_type]
    const data = preset ?? own
    const s = data.default_stock
    if (!s || s.default_limit <= 0) continue
    const c: Condition = { base: s.default_limit, add: s.add_limit, max: s.max_limit }
    out[key] = c
  }
  return out
}

function hitzones(m: Raw): Hitzone[] {
  const list = monsterList.get(emKey(m.em_type))
  const named = new Map<string, string>()
  for (const p of list?.part_table_data ?? []) {
    const name = pick(hn, `HN_Hunternote_ML_Tab_02_Parts${pad(p.part, 2)}`)
    if (name) named.set(`${p.em_meat}|${p.em_meat_group_index}`, name)
  }
  const meatMap: Record<string, string[]> = m.collider_mapping?.meat_map ?? {}
  const out: Hitzone[] = []
  ;(m.meat_data?.meat_container ?? []).forEach((c: Raw, index: number) => {
    const internal = meatMap[String(index)]
    if (!internal) return // 当たり判定のない部位（MHRice の「無効な部位」）
    // 内部名「A：頭部_顎用（クグツ）」→「頭部」
    const fallback = (internal[0] ?? '').replace(/^[^：]*：/, '').replace(/_.*$/, '')
    ;(c.meat_group_info as Raw[]).forEach((g, phase) => {
      out.push({
        part: named.get(`${index}|${phase}`) ?? named.get(`${index}|0`) ?? fallback,
        phase,
        slash: g.slash, impact: g.strike, shot: g.shell,
        fire: g.fire, water: g.water, thunder: g.elect, ice: g.ice, dragon: g.dragon, stun: g.piyo,
      })
    })
  })
  return out
}

const speciesNames = (m: Raw): string | null => {
  const f = monsterList.get(emKey(m.em_type))?.family_type
  const t = tagged(f)
  if (!t) return null
  if (t[0] === 'Species') return pick(hn, `HN_Hunternote_ML_Tab_01_Spec_M${pad(t[1], 2)}`)
  if (t[0] === 'MrSpecies' && t[1] === 0) return pick(hnMr, 'HN_Hunternote_ML_Tab_01_Spec_M1_MR')
  return null
}

const mysteryByEm = new Map<string, Raw[]>()
for (const r of d.mystery_reward_item.param) {
  const k = emKey(r.em_type)
  if (!mysteryByEm.has(k)) mysteryByEm.set(k, [])
  mysteryByEm.get(k)!.push(r)
}
function anomaly(m: Raw): AnomalyReward[] {
  const rs = (mysteryByEm.get(emKey(m.em_type)) ?? []).sort((a, b) => a.lv_lower_limit - b.lv_lower_limit)
  return rs.map((r) => {
    const carveId = itemId(r.reward_item)
    const tables = [
      rewardLotTable(r.quest_reward_table_index, 'クエスト報酬'),
      ...(r.additional_quest_reward_table_index as number[]).map((i) => rewardLotTable(i, '追加報酬')),
      rewardLotTable(r.special_quest_reward_table_index, '特別討究の報酬'),
      rewardLotTable(r.multiple_target_reward_table_index, '複数討伐の報酬'),
      rewardLotTable(r.multiple_fix_reward_table_index, '複数討伐の確定報酬'),
    ].filter((t): t is RewardTable => !!t)
    return {
      lvMin: r.lv_lower_limit,
      lvMax: r.lv_upper_limit,
      special: r.is_special_mystery === true,
      carve: carveId ? { itemId: carveId, num: r.item_num, prob: r.hagibui_probability } : null,
      tables,
    }
  })
}

// 攻撃データから、してくる状態異常と属性を数える
const DEBUFF_KIND: Record<string, InflictKind> = {
  Fire: 'fire', Water: 'water', Thunder: 'thunder', Ice: 'ice', Dragon: 'dragon',
  Poison: 'poison', NoxiousPoison: 'noxious', Paralyze: 'paralyze', ParalyzeShort: 'paralyze', Sleep: 'sleep',
  Bleeding: 'bleed', Bomb: 'blast', OniBomb: 'hellfire', Virus: 'frenzy',
  BubbleS: 'bubble', BubbleL: 'bubble', BubbleRedS: 'bubble', DefenceDown: 'defdown', ResistanceDown: 'resdown',
}
const ATTACK_ELEMENT: Record<string, AttackElement> = {
  Fire: 'fire', Water: 'water', Thunder: 'thunder', Ice: 'ice', Dragon: 'dragon',
}
function countSorted<K extends string>(keys: (K | undefined)[]): { key: K; count: number }[] {
  const c = new Map<K, number>()
  for (const k of keys) if (k) c.set(k, (c.get(k) ?? 0) + 1)
  return [...c].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count)
}
function attacks(m: Raw) {
  const cols = ((m.atk_colliders ?? []) as Raw[]).map((c) => c.data as Raw)
  const debuffs = cols.flatMap((x) => [x.base_debuff_type, x.base_debuff_type2, x.base_debuff_type3].map((t) => DEBUFF_KIND[t as string]))
  for (const x of cols)
    for (const t of [x.base_debuff_type, x.base_debuff_type2, x.base_debuff_type3])
      // Stink・RedS は何の状態異常か確かめられていないので、出さない
      if (t !== 'None' && t !== 'Stink' && t !== 'RedS' && !DEBUFF_KIND[t as string]) warnOnce(`知らない状態異常 ${t}`)
  return {
    inflicts: countSorted(debuffs).map(({ key, count }) => ({ kind: key, count })),
    attackElements: countSorted(cols.map((x) => ATTACK_ELEMENT[x.base_attack_element as string])).map(({ key, count }) => ({ element: key, count })),
  }
}
const warned = new Set<string>()
function warnOnce(msg: string) {
  if (warned.has(msg)) return
  warned.add(msg)
  warn(msg)
}

const monsters: Monster[] = []
const seenMonsters = new Set<string>()
for (const [list, large] of [[d.monsters, true], [d.small_monsters, false]] as [Raw[], boolean][]) {
  for (const m of list) {
    if (m.enemy_type === null || m.enemy_type === undefined) continue
    const idx = pad(m.enemy_type, 3)
    const name = pick(monsterNames, `EnemyIndex${idx}`, `EnemyIndex${idx}_MR`)
    if (!name) continue
    const id = `${pad(m.id, 3)}_${pad(m.sub_id, 2)}`
    if (seenMonsters.has(id)) continue
    seenMonsters.add(id)
    const rewards: Monster['rewards'] = {}
    for (const rank of ['low', 'high', 'master'] as Rank[]) {
      const lot = lots.get(`${emKey(m.em_type)}|${rank}`)
      if (lot) rewards[rank] = lotTables(m.em_type, lot)
    }
    monsters.push({
      id,
      name,
      alias: pick(monsterAliases, `Alias_EnemyIndex${idx}`),
      species: speciesNames(m),
      large,
      hitzones: large ? hitzones(m) : [],
      conditions: large ? conditions(m) : {},
      rewards,
      anomaly: anomaly(m),
      ...(large ? attacks(m) : { inflicts: [], attackElements: [] }),
    })
  }
}

// ---------------------------------------------------------------- 百竜スキル・百竜装飾品
const rsNames = nameMap(d.hyakuryu_skill_name_msg, d.hyakuryu_skill_name_msg_mr)
const rsExplains = nameMap(d.hyakuryu_skill_explain_msg, d.hyakuryu_skill_explain_msg_mr)
const rampageSkills = new Map<string, RampageSkill>()
for (const p of d.hyakuryu_skill.param) {
  const t = tagged(p.id)
  if (!t || t[0] !== 'Skill') continue
  const name = pick(rsNames, `HyakuryuSkill_${pad(t[1], 3)}_Name`)
  if (!name) continue
  rampageSkills.set(`r${t[1]}`, { id: `r${t[1]}`, name, explain: pick(rsExplains, `HyakuryuSkill_${pad(t[1], 3)}_Explain`) ?? '' })
}
const rampageSkillId = (raw: unknown) => {
  const t = tagged(raw)
  return t && t[0] === 'Skill' && rampageSkills.has(`r${t[1]}`) ? `r${t[1]}` : null
}
const rdNames = nameMap(d.hyakuryu_decos_name_msg)
const rdProducts = new Map<string, Raw>()
for (const p of d.hyakuryu_decos_product.param) {
  const t = tagged(p.id)
  if (t) rdProducts.set(`rd${t[1]}`, p)
}
const rampageDecorations: RampageDecoration[] = []
for (const p of [...d.hyakuryu_decos.param].sort((a: Raw, b: Raw) => a.sort_id - b.sort_id)) {
  const t = tagged(p.id)
  if (!t) continue
  const id = `rd${t[1]}`
  const name = pick(rdNames, `HyakuryuDeco_${pad(t[1], 3)}_Name`)
  const sid = rampageSkillId(p.hyakuryu_skill_id)
  const product = rdProducts.get(id)
  if (!name || !sid || !product) continue
  rampageDecorations.push({
    id, name, slotLv: p.decoration_lv, rare: p.rare, rampageSkillId: sid,
    materials: materials(product.item_id_list, product.item_num_list, product.material_category, product.point),
  })
}

// ---------------------------------------------------------------- 武器
const WEAPON_KEYS: [string, WeaponType][] = [
  ['great_sword', 'GreatSword'], ['long_sword', 'LongSword'], ['short_sword', 'ShortSword'], ['dual_blades', 'DualBlades'],
  ['hammer', 'Hammer'], ['horn', 'Horn'], ['lance', 'Lance'], ['gun_lance', 'GunLance'], ['slash_axe', 'SlashAxe'],
  ['charge_axe', 'ChargeAxe'], ['insect_glaive', 'InsectGlaive'], ['light_bowgun', 'LightBowgun'], ['heavy_bowgun', 'HeavyBowgun'], ['bow', 'Bow'],
]
/** 入れ子の base を1段に */
function flatBase(o: Raw, acc: Raw = {}): Raw {
  for (const [k, v] of Object.entries(o)) {
    if (k === 'base' && v && typeof v === 'object' && !Array.isArray(v)) flatBase(v as Raw, acc)
    else acc[k] = v
  }
  return acc
}
const ELEMENTS = new Set(['Fire', 'Water', 'Thunder', 'Ice', 'Dragon', 'Poison', 'Sleep', 'Paralyze', 'Bomb'])
const weapons: Weapon[] = []
for (const [key, wtype] of WEAPON_KEYS) {
  const w = d[key]
  // 実際の ID の種類名（片手剣は ShortSword など）は base_data から読む
  const names = nameMap(w.name, w.name_mr)
  const byId = (list: Raw[]) => {
    const m = new Map<string, Raw>()
    for (const p of list) {
      const f = flatBase(p)
      const t = tagged(f.id)
      if (t) m.set(`${t[0]}-${t[1]}`, f)
    }
    return m
  }
  const product = byId(w.product.param)
  const process = byId(w.process.param)
  // 派生の木：(木の種類, 番号) → 武器
  const treePos = new Map<string, string>()
  for (const t of w.tree.param) {
    const id = tagged(t.weapon_id)
    if (id) treePos.set(`${emKey(t.tree_type)}|${t.index}`, `${id[0]}-${id[1]}`)
  }
  const prevOf = new Map<string, string>()
  for (const t of w.tree.param) {
    const id = tagged(t.weapon_id)
    if (!id || !tagged(t.prev_weapon_type) || t.prev_weapon_index < 0) continue
    const prev = treePos.get(`${emKey(t.prev_weapon_type)}|${t.prev_weapon_index}`)
    if (prev) prevOf.set(`${id[0]}-${id[1]}`, prev)
  }
  for (const raw of [...w.base_data.param].sort((a: Raw, b: Raw) => flatBase(a).sort_id - flatBase(b).sort_id)) {
    const f = flatBase(raw)
    const t = tagged(f.id)
    if (!t) continue
    const id = `${t[0]}-${t[1]}`
    const name = pick(names, `W_${t[0]}_${pad(t[1], 3)}_Name`)
    if (!name || f.atk <= 0) continue // 名前のない・攻撃力0の仮データは省く
    const elements: Weapon['elements'] = []
    if (ELEMENTS.has(f.main_element_type) && f.main_element_val > 0) elements.push({ type: f.main_element_type as ElementType, val: f.main_element_val })
    if (ELEMENTS.has(f.sub_element_type) && f.sub_element_val > 0) elements.push({ type: f.sub_element_type as ElementType, val: f.sub_element_val })
    const toSlots = (counts: number[]) => {
      const out: number[] = []
      counts.forEach((c, i) => { for (let k = 0; k < c; k++) out.push(i + 1) })
      return out.sort((a, b) => b - a)
    }
    const pr = product.get(id)
    const pc = process.get(id)
    weapons.push({
      id,
      type: wtype,
      name,
      rare: f.rare_type,
      atk: f.atk,
      crit: f.critical_rate,
      def: f.def_bonus,
      elements,
      slots: toSlots(f.slot_num_list),
      rampageSlots: toSlots(f.hyakuryu_slot_num_list),
      rampageSkillIds: (f.hyakuryu_skill_id_list as unknown[]).map(rampageSkillId).filter((x): x is string => !!x),
      sharpness: f.sharpness_val_list ?? null,
      handicraft: f.takumi_val_list ?? null,
      craft: pr ? materials(pr.item, pr.item_num, pr.material_category, pr.material_category_num) : [],
      upgradeFrom: prevOf.get(id) ?? null,
      upgrade: pc ? materials(pc.item, pc.item_num, pc.material_category, pc.material_category_num) : [],
    })
  }
}

// ---------------------------------------------------------------- マップ・採取
const mapNames = nameMap(d.map_name, d.map_name_mr)
// MHRice と同じ：番号 12〜15 は名前の番号がずれている
function mapName(id: number): string | null {
  const nameId = ({ 12: 31, 13: 32, 14: 41, 15: 42 } as Record<number, number>)[id] ?? id
  return pick(mapNames, `Stage_Name_${pad(nameId, 2)}`)
}
const popLot = new Map<string, Raw>()
for (const p of d.item_pop_lot.param) popLot.set(`${p.pop_id}|${p.field_type}`, p)
const gathering: GatheringMap[] = []
for (const [key, m] of Object.entries(d.maps as Record<string, Raw>)) {
  const mapId = Number(key)
  const name = mapName(mapId)
  if (!name) continue
  const counts = new Map<number, number>()
  for (const pop of m.pops) {
    const item = pop.kind?.Item
    if (!item?.behavior?.enabled) continue
    counts.set(item.behavior.pop_id, (counts.get(item.behavior.pop_id) ?? 0) + 1)
  }
  const points: GatheringPoint[] = []
  for (const [popId, count] of [...counts.entries()].sort((a, b) => a[0] - b[0])) {
    const lot = popLot.get(`${popId}|${mapId}`) ?? popLot.get(`${popId}|-1`)
    if (!lot) continue
    const loot: GatheringPoint['loot'] = {}
    const low = entries(lot.lower_id, lot.lower_num, lot.lower_probability)
    const high = entries(lot.upper_id, lot.upper_num, lot.upper_probability)
    const master = entries(lot.master_id, lot.master_num, lot.master_probability)
    if (low.length) loot.low = low
    if (high.length) loot.high = high
    if (master.length) loot.master = master
    points.push({ popId, count, loot })
  }
  if (points.length) gathering.push({ mapId, name, points })
}

// ---------------------------------------------------------------- クエスト
const emToMonster = new Map<string, string>()
for (const m of [...d.monsters, ...d.small_monsters]) {
  const id = `${pad(m.id, 3)}_${pad(m.sub_id, 2)}`
  if (seenMonsters.has(id)) emToMonster.set(emKey(m.em_type), id)
}
const questMsgs = nameMap(
  d.quest_hall_msg_mr, d.quest_hall_msg_mr2, d.quest_hall_msg, d.quest_village_msg_mr, d.quest_village_msg,
  d.quest_tutorial_msg, d.quest_arena_msg, d.quest_dlc_msg,
)
const questRewards = new Map<number, Raw>()
for (const r of [...d.quest_data_for_reward.param, ...d.quest_data_for_reward_mr.param]) questRewards.set(r.quest_numer, r)
const asList = (x: Raw | Raw[] | undefined) => (Array.isArray(x) ? x : x ? [x] : []).flatMap((y: Raw) => y.param ?? [])
const questParams: Raw[] = [
  ...d.normal_quest_data.param, ...d.normal_quest_data_mr.param, ...d.dl_quest_data.param, ...asList(d.dl_quest_data_mr),
]
const CATEGORY: Record<string, QuestCategory> = { Village: 'village', Low: 'low', High: 'high', Master: 'master' }
const quests: Quest[] = []
const seenQuests = new Set<number>()
for (const q of questParams) {
  if (!q.quest_no || seenQuests.has(q.quest_no)) continue
  const tag = `QN${pad(q.quest_no, 6)}`
  const name = pick(questMsgs, `${tag}_01_MR`, `${tag}_01`)
  const category = CATEGORY[q.enemy_level as string]
  if (!name || !category) continue
  seenQuests.add(q.quest_no)
  const lv = /^QL(\d+)(Ex)?$/.exec(q.quest_level)
  const monstersIn = (list: unknown[]) => [...new Set(list.map((e) => emToMonster.get(emKey(e))).filter((x): x is string => !!x))]
  const r = questRewards.get(q.quest_no)
  const rewards = r
    ? [
        rewardLotTable(r.common_material_reward_table_index, '基本報酬'),
        rewardLotTable(r.additional_target_reward_table_index, '追加の目的報酬'),
        ...(r.additional_quest_reward_table_index as number[]).map((i) => rewardLotTable(i, '追加報酬')),
      ].filter((t): t is RewardTable => !!t)
    : []
  quests.push({
    no: q.quest_no,
    name,
    category,
    star: lv ? Number(lv[1]) : 0,
    ex: !!lv?.[2],
    types: (q.quest_type as string[]).filter((x) => x !== 'None'),
    mapId: q.map_no,
    mapName: mapName(q.map_no),
    goal: pick(questMsgs, `${tag}_04_MR`, `${tag}_04`),
    targetIds: monstersIn(q.tgt_em_type),
    monsterIds: monstersIn(q.boss_em_type),
    rewards,
  })
}

// ---------------------------------------------------------------- 護石の錬金
const alchemyBySkill = new Map<string, SkillAlchemy>()
for (const a of d.alchemy_pl_skill.param) {
  const sid = skillId(a.skill_id)
  if (!sid || !skills.has(sid)) continue
  const dummy = a.pick_rate === 0 && [...a.skill1_rate_list, ...a.skill2_rate_list, ...a.miss_rate_list].every((x: number) => x === 0)
  if (dummy) continue
  if (!alchemyBySkill.has(sid)) alchemyBySkill.set(sid, { skillId: sid, grade: a.grade, patterns: [] })
  alchemyBySkill.get(sid)!.patterns.push({
    pattern: a.patturn as AlchemyPattern,
    pick: a.pick_rate,
    skill1: a.skill1_rate_list,
    skill2: a.skill2_rate_list,
  })
}

// ---------------------------------------------------------------- 検索用の名前の一覧
// 漢字の名前でも、ひらがなで探せるように読み仮名を付ける（kuromoji の辞書。読みは完璧ではないので、名前そのものでも探す）
async function searchIndex(): Promise<SearchRow[]> {
  const kuromoji = createRequire(import.meta.url)('kuromoji') as typeof import('kuromoji')
  const tokenizer = await new Promise<import('kuromoji').Tokenizer<import('kuromoji').IpadicFeatures>>((ok, ng) =>
    kuromoji.builder({ dicPath: join(ROOT, 'node_modules/kuromoji/dict') }).build((e, t) => (e ? ng(e) : ok(t))),
  )
  const reading = (name: string) =>
    /[\u4e00-\u9fff]/.test(name) ? tokenizer.tokenize(name).map((t) => (t.reading && t.reading !== '*' ? t.reading : t.surface_form)).join('') : ''
  const rows: SearchRow[] = []
  const add = (kind: SearchKind, id: string, name: string) => rows.push([kind, id, name, reading(name)])
  monsters.forEach((m) => add('monster', m.id, m.name))
  itemList.forEach((i) => add('item', i.id, i.name))
  skills.forEach((x) => add('skill', x.id, x.name))
  decorations.forEach((x) => add('deco', x.id, x.name))
  armor.forEach((x) => add('armor', String(x.id), x.name))
  weapons.forEach((x) => add('weapon', x.id, x.name))
  quests.forEach((q) => add('quest', String(q.no), q.name))
  gathering.forEach((g) => add('map', String(g.mapId), g.name))
  return rows
}

// ---------------------------------------------------------------- 書き出し
// 使われているアイテムだけ残す（報酬・素材・珠など）
const used = new Set<string>()
const useMat = (ms: Material[]) => ms.forEach((m) => m.itemId && used.add(m.itemId))
decorations.forEach((x) => useMat(x.materials))
rampageDecorations.forEach((x) => useMat(x.materials))
weapons.forEach((w) => { useMat(w.craft); useMat(w.upgrade) })
gathering.forEach((g) => g.points.forEach((p) => Object.values(p.loot).forEach((es) => es.forEach((e) => used.add(e.itemId)))))
quests.forEach((q) => q.rewards.forEach((t) => t.entries.forEach((e) => used.add(e.itemId))))
armor.forEach((s) => s.pieces.forEach((p) => useMat(p.materials)))
monsters.forEach((m) => {
  Object.values(m.rewards).forEach((ts) => ts.forEach((t) => t.entries.forEach((e) => used.add(e.itemId))))
  m.anomaly.forEach((a) => {
    if (a.carve) used.add(a.carve.itemId)
    a.tables.forEach((t) => t.entries.forEach((e) => used.add(e.itemId)))
  })
})
const itemList = [...items.values()].filter((i) => used.has(i.id) || i.type === 'Material')
for (const id of used) if (!items.has(id)) warn(`名前のないアイテムが使われている ${id}`)

const meta: DataMeta = {
  source: 'MHRice',
  sourceUrl: 'https://github.com/wwylele/mhrice',
  license: 'MIT OR Apache-2.0',
  gameVersion: '16.0.1',
  sourceUpdatedAt: statSync(SRC).mtime.toISOString(),
  builtAt: new Date().toISOString(),
}

mkdirSync(OUT, { recursive: true })
const write = (name: string, data: unknown) => {
  const s = JSON.stringify(data)
  writeFileSync(join(OUT, name), s)
  console.log(`${name}\t${(s.length / 1024).toFixed(0)} KB`)
}
write('meta.json', meta)
write('items.json', itemList)
write('skills.json', [...skills.values()])
write('decorations.json', decorations)
write('armor.json', armor)
write('monsters.json', monsters)
write('weapons.json', weapons)
write('rampage-skills.json', [...rampageSkills.values()])
write('rampage-decorations.json', rampageDecorations)
write('gathering.json', gathering)
write('quests.json', quests)
write('alchemy.json', [...alchemyBySkill.values()])
write('search-index.json', await searchIndex())
writeFileSync(join(ROOT, '.cache', 'build-log.txt'), log.join('\n'))
console.log(`アイテム ${itemList.length}・スキル ${skills.size}・装飾品 ${decorations.length}・防具シリーズ ${armor.length}・モンスター ${monsters.length}`)
console.log(`武器 ${weapons.length}・百竜スキル ${rampageSkills.size}・百竜装飾品 ${rampageDecorations.length}・採取マップ ${gathering.length}・クエスト ${quests.length}・錬金のスキル ${alchemyBySkill.size}`)
console.log(`注意 ${log.length} 件（.cache/build-log.txt）`)
