// Bossar som summonas med items: vem har vilka delar och hur många summons de räcker till.
// Ren uträkning här; all skrivning går via databasens funktioner (migrationen bossar).
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

/** shared = vem som helst har delarna, distinct = en egen spelare per del, bearer = samma karaktär kombinerar */
export type BossRule = 'shared' | 'distinct' | 'bearer'
export const BOSS_RULES: BossRule[] = ['shared', 'distinct', 'bearer']

export interface Boss {
  id: string
  name: string
  zone: string | null
  group_size: number | null
  rule: BossRule
  note: string | null
  wiki_url: string | null
  position: number
}

export interface BossPart {
  id: string
  boss_id: string
  name: string
  /** Antal per summon */
  qty: number
  /** UNIQUE: högst en per karaktär */
  is_unique: boolean
  /** Saknar NODROP: går att ge bort */
  tradeable: boolean
  /** Ensam räcker till en summon (förseglad Reliquary) */
  completes: boolean
  dropped_by: string | null
  wiki_url: string | null
  wiki_icon: string | null
  position: number
}

export interface Holding {
  part_id: string
  character_id: string | null
  guest_id: string | null
  /** Guildmedlem utan konto */
  ally_id: string | null
  qty: number
}

/** En karaktär på bossidan (boss_roster). player är en hashad nyckel: samma nyckel = samma spelare. */
export interface Bearer {
  kind: 'char' | 'guest' | 'ally'
  id: string
  name: string
  class: string | null
  player: string
  has_player: boolean
  is_main: boolean
  mine: boolean
}

export interface UsedPart { part: string; kind: Bearer['kind']; id: string; qty: number }

export interface BossKill {
  id: string
  boss_id: string
  killed_on: string
  participants: string[]
  loot: string | null
  used: (UsedPart & { name: string; who: string | null })[]
  chapter_id: string | null
  created_at: string
}

export interface ChapterRef { id: string; title: string; played_on: string }

// ---------- Uträkning ----------

/** Antal per del och karaktär: qty(partId, bearerId) */
export type Qty = (part: string, bearer: string) => number

const holder = (h: Holding) => h.character_id ?? h.guest_id ?? h.ally_id

export function qtyOf(holdings: Holding[]): Qty {
  const m = new Map(holdings.map((h) => [`${h.part_id}:${holder(h)}`, h.qty]))
  return (part, bearer) => m.get(`${part}:${bearer}`) ?? 0
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/**
 * k omgångar där varje del hålls av en egen spelare. En spelare kan hålla en del per omgång, alltså
 * högst k delar totalt, och varje del behövs k gånger. Går det att fördela så, går det också att dela
 * upp i k omgångar (kantfärgning av en bipartit multigraf), så ett maxflöde räcker som svar.
 */
function distinctFlow(parts: BossPart[], roster: Bearer[], qty: Qty, k: number): number[][] | null {
  const players = [...new Set(roster.map((b) => b.player))]
  const cap = parts.map((p) => players.map((pl) =>
    Math.min(k, sum(roster.filter((b) => b.player === pl).map((b) => Math.floor(qty(p.id, b.id) / p.qty))))))
  const flow = parts.map(() => players.map(() => 0))
  const load = players.map(() => 0)
  // Utökande väg från en del: ta en ledig spelare, eller flytta en annan del från en full
  const assign = (i: number, seen: Set<number>): boolean => {
    for (let j = 0; j < players.length; j++) {
      if (seen.has(j) || flow[i][j] >= cap[i][j]) continue
      seen.add(j)
      if (load[j] < k) {
        flow[i][j]++
        load[j]++
        return true
      }
      for (let o = 0; o < parts.length; o++) {
        if (o === i || flow[o][j] === 0) continue
        flow[o][j]--
        if (assign(o, seen)) {
          flow[i][j]++
          return true
        }
        flow[o][j]++
      }
    }
    return false
  }
  for (let i = 0; i < parts.length; i++) for (let n = 0; n < k; n++) if (!assign(i, new Set())) return null
  return flow
}

const needed = (parts: BossPart[]) => parts.filter((p) => !p.completes)
const totalOf = (p: BossPart, roster: Bearer[], qty: Qty) => sum(roster.map((b) => qty(p.id, b.id)))

/** Delarna som måste sitta på samma karaktär när den kombinerar. */
const bound = (boss: Boss, parts: BossPart[]) => (boss.rule === 'bearer' ? needed(parts).filter((p) => !p.tradeable) : [])

/** Hur många kompletta uppsättningar delarna räcker till, utan redan färdiga. */
export function setsReady(boss: Boss, parts: BossPart[], roster: Bearer[], qty: Qty): number {
  const need = needed(parts)
  if (need.length === 0) return 0
  const pooled = Math.min(...need.map((p) => Math.floor(totalOf(p, roster, qty) / p.qty)))
  if (boss.rule === 'distinct') {
    let k = 0
    while (k < pooled && distinctFlow(need, roster, qty, k + 1)) k++
    return k
  }
  const own = bound(boss, parts)
  if (own.length === 0) return pooled
  return Math.min(pooled, sum(roster.map((b) => Math.min(...own.map((p) => Math.floor(qty(p.id, b.id) / p.qty))))))
}

export function finishedReady(parts: BossPart[], roster: Bearer[], qty: Qty): number {
  return sum(parts.filter((p) => p.completes).map((p) => totalOf(p, roster, qty)))
}

export const summonsReady = (boss: Boss, parts: BossPart[], roster: Bearer[], qty: Qty) =>
  setsReady(boss, parts, roster, qty) + finishedReady(parts, roster, qty)

export interface Missing {
  parts: { part: BossPart; n: number }[]
  /** bearer: karaktären som är närmast att kunna kombinera en till */
  bearer?: Bearer
  /** distinct: delarna finns, men för få olika spelare har dem */
  tooFewPlayers?: boolean
}

/** Vad som saknas för en summon till, utöver dem som redan är klara. */
export function missingForNext(boss: Boss, parts: BossPart[], roster: Bearer[], qty: Qty): Missing {
  const k = setsReady(boss, parts, roster, qty) + 1
  const own = bound(boss, parts)
  const pooled = needed(parts).filter((p) => !own.includes(p))
    .map((part) => ({ part, n: k * part.qty - totalOf(part, roster, qty) })).filter((m) => m.n > 0)
  if (own.length > 0) {
    // Den som har flest av delarna till ännu en uppsättning. Är det redan k hela uppsättningar saknas bara pooled.
    const full = sum(roster.map((b) => Math.min(...own.map((p) => Math.floor(qty(p.id, b.id) / p.qty)))))
    if (full >= k) return { parts: pooled }
    const lacking = roster.map((b) => {
      const sets = Math.min(...own.map((p) => Math.floor(qty(p.id, b.id) / p.qty)))
      // En UNIQUE-del till går inte att bära, så den som redan har en hel uppsättning räknas inte
      if (own.some((p) => p.is_unique) && sets > 0) return null
      return { b, miss: own.map((part) => ({ part, n: (sets + 1) * part.qty - qty(part.id, b.id) })).filter((m) => m.n > 0) }
    }).filter((x) => x !== null)
    const best = lacking.sort((a, z) => a.miss.length - z.miss.length || sum(a.miss.map((m) => m.n)) - sum(z.miss.map((m) => m.n)))[0]
    if (!best) return { parts: [...own.map((part) => ({ part, n: part.qty })), ...pooled] }
    return { parts: [...best.miss, ...pooled], bearer: best.miss.length < own.length ? best.b : undefined }
  }
  if (boss.rule === 'distinct' && pooled.length === 0) return { parts: [], tooFewPlayers: true }
  return { parts: pooled }
}

/**
 * Förslag på vems delar som går åt till en summon. finished = använd en redan färdig del.
 * Ger null när delarna inte räcker.
 */
export function suggestUse(boss: Boss, parts: BossPart[], roster: Bearer[], qty: Qty, finished: boolean): UsedPart[] | null {
  const take = (p: BossPart, b: Bearer, n: number): UsedPart => ({ part: p.id, kind: b.kind, id: b.id, qty: n })
  if (finished) {
    for (const p of parts.filter((x) => x.completes)) {
      const b = roster.find((x) => qty(p.id, x.id) > 0)
      if (b) return [take(p, b, 1)]
    }
    return null
  }
  const need = needed(parts)
  const sets = setsReady(boss, parts, roster, qty)
  if (sets === 0) return null
  if (boss.rule === 'distinct') {
    const flow = distinctFlow(need, roster, qty, 1)
    if (!flow) return null
    const players = [...new Set(roster.map((b) => b.player))]
    return need.map((p, i) => {
      const pl = players[flow[i].findIndex((n) => n > 0)]
      return take(p, roster.find((b) => b.player === pl && qty(p.id, b.id) >= p.qty)!, p.qty)
    })
  }
  const own = bound(boss, parts)
  const combiner = own.length ? roster.find((b) => own.every((p) => qty(p.id, b.id) >= p.qty)) : undefined
  if (own.length && !combiner) return null
  const use: UsedPart[] = []
  for (const p of need) {
    if (combiner && own.includes(p)) {
      use.push(take(p, combiner, p.qty))
      continue
    }
    let left = p.qty
    // Den som kombinerar först, sedan den som har flest
    const order = [...roster].sort((a, b) => Number(b.id === combiner?.id) - Number(a.id === combiner?.id) || qty(p.id, b.id) - qty(p.id, a.id))
    for (const b of order) {
      const n = Math.min(left, qty(p.id, b.id))
      if (n > 0) use.push(take(p, b, n))
      left -= n
      if (left === 0) break
    }
  }
  return use
}

/** Fel i ett val av delar, eller null om det går att summona så. */
export type UseProblem = 'amount' | 'samePlayer' | 'sameBearer'
export function checkUse(boss: Boss, parts: BossPart[], roster: Bearer[], use: UsedPart[]): UseProblem | null {
  if (use.length === 1 && parts.find((p) => p.id === use[0].part)?.completes) return null
  const need = needed(parts)
  if (need.some((p) => sum(use.filter((u) => u.part === p.id).map((u) => u.qty)) !== p.qty)) return 'amount'
  const player = (u: UsedPart) => roster.find((b) => b.id === u.id)?.player ?? u.id
  if (boss.rule === 'distinct') {
    const holders = need.map((p) => use.filter((u) => u.part === p.id).map(player))
    if (holders.some((h) => h.length !== 1) || new Set(holders.flat()).size !== need.length) return 'samePlayer'
  }
  const own = bound(boss, parts).map((p) => p.id)
  if (own.length && new Set(use.filter((u) => own.includes(u.part)).map((u) => u.id)).size !== 1) return 'sameBearer'
  return null
}

/** Spelare vars delar ligger på flera karaktärer: de måste logga om mellan delarna. */
export function relogNames(roster: Bearer[], use: UsedPart[]): string[] {
  const by = new Map<string, Set<string>>()
  for (const u of use) {
    const b = roster.find((x) => x.id === u.id)
    if (b) by.set(b.player, (by.get(b.player) ?? new Set()).add(b.name))
  }
  return [...by.values()].filter((s) => s.size > 1).flatMap((s) => [...s])
}

// ---------- Laddning och skrivning ----------

interface BossData {
  bosses: Boss[]
  parts: BossPart[]
  holdings: Holding[]
  roster: Bearer[]
  kills: BossKill[]
  chapters: ChapterRef[]
}

/** Ordningen i tabellen: gänget, gästerna, resten av guilden */
const KINDS: Bearer['kind'][] = ['char', 'guest', 'ally']

export function useBosses() {
  const [data, setData] = useState<BossData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const [b, p, h, r, k, c] = await Promise.all([
      supabase.from('bosses').select('*').order('position').order('name'),
      supabase.from('boss_parts').select('*').order('position'),
      supabase.from('boss_holdings').select('part_id, character_id, guest_id, ally_id, qty'),
      supabase.rpc('boss_roster'),
      supabase.from('boss_kills').select('*').order('killed_on', { ascending: false }).order('created_at', { ascending: false }),
      // Bara kapitel man får läsa kommer med; saknas kapitlet visas ingen länk
      supabase.from('chronicle_chapters').select('id, title, played_on').order('played_on', { ascending: false }),
    ])
    const err = b.error ?? p.error ?? h.error ?? r.error ?? k.error
    setError(err?.message ?? null)
    if (err) return
    const roster = (r.data as Bearer[]).sort((x, y) =>
      Number(y.mine) - Number(x.mine) || KINDS.indexOf(x.kind) - KINDS.indexOf(y.kind)
      || Number(y.is_main) - Number(x.is_main) || x.name.localeCompare(y.name, 'sv'))
    setData({
      bosses: b.data as Boss[], parts: p.data as BossPart[], holdings: h.data as Holding[], roster,
      kills: k.data as BossKill[], chapters: (c.data as ChapterRef[]) ?? [],
    })
  }, [])

  // Flera bockar i samtidigt under kvällen: hämta nytt när man kommer tillbaka till fliken
  useEffect(() => {
    reload()
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [reload])

  /** Visar det nya antalet direkt; sidan laddas om från databasen om det inte gick att spara. */
  const setQty = useCallback(async (part: string, b: Bearer, qty: number) => {
    setData((d) => d && {
      ...d,
      holdings: [
        ...d.holdings.filter((h) => h.part_id !== part || holder(h) !== b.id),
        ...(qty > 0 ? [{ part_id: part, character_id: b.kind === 'char' ? b.id : null, guest_id: b.kind === 'guest' ? b.id : null, ally_id: b.kind === 'ally' ? b.id : null, qty }] : []),
      ],
    })
    const { error } = await supabase.rpc('set_boss_qty', { p_part: part, p_kind: b.kind, p_id: b.id, p_qty: qty })
    if (error) {
      await reload()
      setError(error.message)
    } else setError(null)
  }, [reload])

  return { data, error, reload, setQty }
}

/** Loot sparas som text med ett item per rad. */
export const joinLoot = (names: string[]) => names.join('\n')

/** Itemen i loggens loot. Äldre, handskrivna rader kan ha flera items med komma emellan. */
export function splitLoot(loot: string, known: (name: string) => boolean): string[] {
  return loot.split('\n').flatMap((line) => (known(line.trim()) ? [line] : line.split(','))).map((s) => s.trim()).filter(Boolean)
}

export interface SummonInput { date: string; participants: string[]; loot: string; chapter: string | null }

export async function summon(boss: Boss, use: UsedPart[], s: SummonInput): Promise<string | null> {
  const { error } = await supabase.rpc('summon_boss', {
    p_boss: boss.id, p_use: use, p_date: s.date, p_participants: s.participants, p_loot: s.loot, p_chapter: s.chapter,
  })
  return error?.message ?? null
}

export async function combine(boss: Boss, use: UsedPart[], on: Pick<UsedPart, 'kind' | 'id'>): Promise<string | null> {
  const { error } = await supabase.rpc('combine_boss_parts', { p_boss: boss.id, p_use: use, p_kind: on.kind, p_id: on.id })
  return error?.message ?? null
}

export async function undoSummon(id: string): Promise<string | null> {
  const { error } = await supabase.rpc('undo_summon', { p_kill: id })
  return error?.message ?? null
}

// ---------- Guildmedlemmar utan konto ----------

export interface Ally { id: string; name: string; class: string | null; player: string | null }

/** Bara redaktörer får läsa listan; spelarnamnen lämnas inte ut till andra. */
export async function loadAllies(): Promise<{ allies: Ally[]; error: string | null }> {
  const { data, error } = await supabase.from('boss_allies').select('id, name, class, player').order('name')
  return { allies: (data as Ally[]) ?? [], error: error?.message ?? null }
}

/** Sparar en guildmedlem och ger tillbaka id. taken = namnet finns redan. */
export async function saveAlly(a: Omit<Ally, 'id'> & { id?: string }): Promise<{ id: string | null; taken: boolean; error: string | null }> {
  const row = { name: a.name.trim(), class: a.class || null, player: a.player?.trim() || null }
  const { data, error } = a.id
    ? await supabase.from('boss_allies').update(row).eq('id', a.id).select('id').single()
    : await supabase.from('boss_allies').insert(row).select('id').single()
  return { id: data?.id ?? null, taken: error?.code === '23505', error: error?.message ?? null }
}

export async function deleteAlly(id: string): Promise<string | null> {
  const { error } = await supabase.from('boss_allies').delete().eq('id', id)
  return error?.message ?? null
}

// ---------- Redigera bossar ----------

export type BossDraft = Pick<Boss, 'name' | 'zone' | 'group_size' | 'rule' | 'note'>
export type PartDraft = Omit<BossPart, 'id' | 'boss_id' | 'position'> & { id?: string }

/** Sparar bossen och dess delar. Delar som tagits bort i formuläret raderas med sina antal. */
export async function saveBoss(id: string | null, d: BossDraft, parts: PartDraft[], old: BossPart[], position: number): Promise<string | null> {
  const row = { ...d, name: d.name.trim(), zone: d.zone?.trim() || null, note: d.note?.trim() || null }
  const b = id
    ? await supabase.from('bosses').update(row).eq('id', id).select('id').single()
    : await supabase.from('bosses').insert({ ...row, position }).select('id').single()
  if (b.error) return b.error.message
  const gone = old.filter((o) => !parts.some((p) => p.id === o.id)).map((o) => o.id)
  if (gone.length) {
    const { error } = await supabase.from('boss_parts').delete().in('id', gone)
    if (error) return error.message
  }
  for (const [i, { id: partId, ...p }] of parts.entries()) {
    const data = { ...p, position: i + 1 }
    const { error } = partId
      ? await supabase.from('boss_parts').update(data).eq('id', partId)
      : await supabase.from('boss_parts').insert({ ...data, boss_id: b.data.id })
    if (error) return error.message
  }
  return null
}

export async function deleteBoss(id: string): Promise<string | null> {
  const { error } = await supabase.from('bosses').delete().eq('id', id)
  return error?.message ?? null
}
