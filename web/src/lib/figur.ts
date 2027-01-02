// 3D-figurerna i Armory: vilka karaktärer som har en, och hur det de bär blir delar på figuren.
// Själva figuren (figur/scen.js) laddas först när någon väljer 3D.
import type { Del } from '../figur/scen'
import { slotBase } from './armory'
import type { Character, Item } from './types'

/** Itemet som figuren är ritad efter, per slot. Andra items i slotten lånar samma utseende tills de ritas. */
export type Looks = Record<string, string>

const GABBEX: Looks = {
  HEAD: 'Driftwood Crown',
  SHOULDERS: 'Mawchant Leather Mantle',
  BACK: 'Valtheris Cloak',
  CHEST: 'Wyvern Hide Tunic',
  WRIST: 'Stitched Scrap Vambrace',
  HANDS: 'Tough Ligament Gloves',
  WAIST: 'Tattered Hide Belt',
  LEGS: 'Silentstride Breeches',
  FEET: 'Slippers of Renewal',
  PRIMARY: 'Amethystine Serpent Mace',
  SECONDARY: 'Rimelea Board',
}

/** Del på figuren per slot. Handled 1 står till vänster i dockan, alltså på hans högra arm. */
const PART: Record<string, Del> = {
  HEAD: 'diadem', SHOULDERS: 'axelskydd', BACK: 'mantel', CHEST: 'väst',
  WRIST_1: 'armskyddR', WRIST_2: 'armskyddL', HANDS: 'handskar', WAIST: 'bälte', LEGS: 'byxor', FEET: 'fotlindor',
  PRIMARY: 'klubba', SECONDARY: 'sköld',
}

/** Utseendet för karaktären, eller null om den inte är ritad. */
export function figurFor(char: Pick<Character, 'name' | 'race'>): Looks | null {
  return char.name.toLowerCase() === 'gabbex' && char.race === 'Halfling' ? GABBEX : null
}

export interface Dressed {
  parts: Partial<Record<Del, boolean>>
  /** Slots där ett annat item än det ritade sitter, så att utseendet är lånat */
  standIn: string[]
  /** Slots med något som inte liknar delen (ett vapen i sköldhanden) och därför inte visas */
  hidden: string[]
}

export function dress(looks: Looks, worn: Map<string, Item>): Dressed {
  const out: Dressed = { parts: { ryggsäck: true }, standIn: [], hidden: [] }
  for (const [slot, part] of Object.entries(PART)) {
    const item = worn.get(slot)
    const drawn = item?.name === looks[slotBase(slot)]
    // Bara sköldar har AC i sekundärhanden; vapen och hållna föremål är inte ritade
    const fits = !!item && (drawn || slot !== 'SECONDARY' || !!item.ac)
    out.parts[part] = fits
    if (item && !drawn) (fits ? out.standIn : out.hidden).push(slot)
  }
  return out
}

const KEY = 'mnm:armory3d'

/** Valet porträtt/3D sparas i webbläsaren. */
export function wants3D(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function saveWants3D(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    /* privat läge: gäller bara nu */
  }
}
