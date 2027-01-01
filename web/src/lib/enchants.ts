// Enchants som går att lägga på ett item: vilka stats varje slot kan få och vad de fem nivåerna ger.
// Tabellen kommer från Monsters and Memories Wiki (2027-01): 60 sorter i 5 nivåer. Vapen, sköld och
// armar har inga på wikin. De exakta namnen läses ur vår kopia av wikins items (wiki_items).
import { useEffect, useState } from 'react'
import { slotBase } from './armory'
import { supabase } from './supabase'
import type { Item } from './types'

/** Nivåerna som de heter i spelet; '' är den vanliga, utan ord i namnet. */
export const TIERS = ['Minor', 'Lesser', '', 'Greater', 'Exceptional'] as const
export type Tier = (typeof TIERS)[number]

export interface Enchant {
  /** Spelets namn, t.ex. 'Enchant Necklace: Greater Wisdom'. null när vi inte vet det exakta namnet. */
  name: string | null
  stats: Record<string, number>
}

const RESISTS = ['SV_FIRE', 'SV_COLD', 'SV_POISON', 'SV_DISEASE', 'SV_MAGIC', 'SV_CORRUPTION', 'SV_HOLY', 'SV_ELEC']

/** Slot (som i items.slots) -> ordet i enchantens namn och stats den kan ge. */
const BY_SLOT: Record<string, { word: string; stats: string[] }> = {
  HEAD: { word: 'Helm', stats: ['INT', 'WIS', 'STA', 'SV_DISEASE'] },
  FACE: { word: 'Mask', stats: ['CHA', 'DEX', 'SV_POISON', 'SV_DISEASE'] },
  NECK: { word: 'Necklace', stats: ['INT', 'WIS', 'CHA'] },
  EAR: { word: 'Earring', stats: ['CHA', 'MANA'] },
  FINGER: { word: 'Ring', stats: ['CHA', 'HP'] },
  SHOULDERS: { word: 'Shoulder', stats: ['STR', 'DEX', ...RESISTS] },
  BACK: { word: 'Cloak', stats: ['AGI', 'SV_COLD', 'SV_MAGIC', 'SV_POISON', 'SV_CORRUPTION'] },
  CHEST: { word: 'Chest', stats: ['HP', 'MANA', 'SV_FIRE', 'SV_MAGIC'] },
  WRIST: { word: 'Bracer', stats: ['STR', 'STA', 'INT', 'WIS'] },
  HANDS: { word: 'Gloves', stats: ['AGI', 'DEX', 'SV_COLD', 'SV_ELEC'] },
  WAIST: { word: 'Belt', stats: ['STR', 'AGI', 'SV_ELEC', 'SV_HOLY'] },
  LEGS: { word: 'Legs', stats: ['STR', 'STA', ...RESISTS] },
  FEET: { word: 'Boots', stats: ['AGI', 'DEX', 'SV_COLD', 'SV_FIRE'] },
}

/** Värdet per nivå: stats +1 till +5, resistenser +2 till +10, HP och Mana +5 till +25. */
export function enchantValue(stat: string, tier: Tier): number {
  const step = stat === 'HP' || stat === 'MANA' ? 5 : stat.startsWith('SV_') ? 2 : 1
  return (TIERS.indexOf(tier) + 1) * step
}

/** Slotar där itemet kan få en enchant: slotten det sitter i, annars alla det passar i. */
export function enchantSlots(item: Pick<Item, 'slots' | 'equipped_slot'>): string[] {
  const slots = item.equipped_slot ? [slotBase(item.equipped_slot)] : item.slots
  return slots.filter((s) => s in BY_SLOT)
}

export const statsFor = (slot: string): string[] => BY_SLOT[slot]?.stats ?? []

// Reserv när wikikopian inte svarar: mönstret är sett på INT och WIS i förrådet. Övriga stats får då inget namn.
const ATTR_NAMES: Record<string, string> = {
  STR: 'Strength', STA: 'Stamina', AGI: 'Agility', DEX: 'Dexterity', INT: 'Intelligence', WIS: 'Wisdom', CHA: 'Charisma',
}

/** Ord i wikins namn -> stat */
const STAT_WORDS: [RegExp, string][] = [
  ...Object.entries(ATTR_NAMES).map(([k, w]): [RegExp, string] => [new RegExp(`\\b${w}\\b`, 'i'), k]),
  [/\b(health|hit ?points?|hp)\b/i, 'HP'],
  [/\bmana\b/i, 'MANA'],
  [/\bfire\b/i, 'SV_FIRE'],
  [/\bcold\b/i, 'SV_COLD'],
  [/\bpoison\b/i, 'SV_POISON'],
  [/\bdisease\b/i, 'SV_DISEASE'],
  [/\bmagic\b/i, 'SV_MAGIC'],
  [/\bcorruption\b/i, 'SV_CORRUPTION'],
  [/\bholy\b/i, 'SV_HOLY'],
  [/\belectric(ity|al)?\b/i, 'SV_ELEC'],
]

const keyOf = (slot: string, stat: string, tier: Tier) => `${slot}:${stat}:${tier}`

/** 'Enchant Necklace: Greater Wisdom' -> 'NECK:WIS:Greater'. null för det som inte finns i tabellen. */
export function enchantKey(name: string): string | null {
  const m = name.trim().match(/^Enchant ([A-Za-z]+):\s*(?:(Minor|Lesser|Greater|Exceptional)\s+)?(.+)$/i)
  if (!m) return null
  const word = m[1].toLowerCase().replace(/s$/, '')
  const slot = Object.keys(BY_SLOT).find((s) => BY_SLOT[s].word.toLowerCase().replace(/s$/, '') === word)
  const stat = STAT_WORDS.find(([re]) => re.test(m[3]))?.[1]
  const tier = TIERS.find((x) => x.toLowerCase() === (m[2] ?? '').toLowerCase())
  return slot && stat && tier !== undefined && BY_SLOT[slot].stats.includes(stat) ? keyOf(slot, stat, tier) : null
}

type Names = ReadonlyMap<string, string>
const NO_NAMES: Names = new Map()
let loading: Promise<Names> | null = null

/** Namnen ur wikikopian. Går de inte att hämta fungerar väljaren ändå, och nästa försök börjar om. */
function loadNames(): Promise<Names> {
  loading ??= Promise.resolve(supabase.from('wiki_items').select('name').ilike('name', 'Enchant %').order('name').limit(1000))
    .then(({ data, error }) => {
      if (error) throw error
      const names = new Map<string, string>()
      for (const { name } of (data as { name: string }[]) ?? []) {
        const key = enchantKey(name)
        if (key && !names.has(key)) names.set(key, name.trim())
      }
      return names
    })
    .catch(() => {
      loading = null
      return NO_NAMES
    })
  return loading
}

export function useEnchantNames(): Names {
  const [names, setNames] = useState<Names>(NO_NAMES)
  useEffect(() => {
    let live = true
    loadNames().then((n) => { if (live) setNames(n) })
    return () => { live = false }
  }, [])
  return names
}

export function makeEnchant(names: Names, slot: string, stat: string, tier: Tier): Enchant {
  const attr = ATTR_NAMES[stat]
  return {
    name: names.get(keyOf(slot, stat, tier))
      ?? (attr ? `Enchant ${BY_SLOT[slot].word}: ${tier ? `${tier} ` : ''}${attr}` : null),
    stats: { [stat]: enchantValue(stat, tier) },
  }
}

export const hasEnchant = (i: Pick<Item, 'enchant_name' | 'enchant_stats'>) =>
  !!i.enchant_name || Object.keys(i.enchant_stats ?? {}).length > 0

/** Är det den här enchanten som sitter på itemet? Namnet kan saknas eller vara skrivet för hand. */
export function isCurrent(stats: Record<string, number> | null | undefined, stat: string, tier: Tier): boolean {
  const keys = Object.keys(stats ?? {})
  return keys.length === 1 && keys[0] === stat && stats![stat] === enchantValue(stat, tier)
}

/** Finns itemets enchant i väljaren för de här slotarna? */
export const isListed = (stats: Record<string, number> | null | undefined, slots: string[]) =>
  slots.some((s) => statsFor(s).some((stat) => TIERS.some((tier) => isCurrent(stats, stat, tier))))
