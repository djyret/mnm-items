// Statsrutan i spelets stil (Health/Mana/End/AC, Statistik, Resistenser). Utan grundstats bara
// bonus från gear; med grundstats visas attributen som grund + gear.
// Används i Armory och på startsidans karaktärsblad.
import type { MouseEvent } from 'react'
import { TRAITS, cleanPoints, cleanTrait, traitBonus } from '../lib/basestats'
import { statHelp } from '../lib/constants'
import { useI18n } from '../lib/i18n'
import type { Item } from '../lib/types'
import { canHover, useHoverBox } from './ItemHover'

// Samma uppställning som spelets karaktärsfönster: två kolumner per block
const VITALS = ['HP', 'MANA', 'END', 'AC'] as const
const ATTRS = [['STR', 'STA', 'AGI', 'DEX'], ['INT', 'WIS', 'CHA']] as const
const RESISTS = [['SV_COLD', 'SV_CORRUPTION', 'SV_DISEASE', 'SV_ELEC'], ['SV_FIRE', 'SV_HOLY', 'SV_MAGIC', 'SV_POISON']] as const
const SHORT: Record<string, string> = {
  SV_COLD: 'Cold', SV_CORRUPTION: 'Corr', SV_DISEASE: 'Dis', SV_ELEC: 'Elec',
  SV_FIRE: 'Fire', SV_HOLY: 'Holy', SV_MAGIC: 'Mag', SV_POISON: 'Poi',
  HP: 'Health', MANA: 'Mana', END: 'Endurance', AC: 'Armor Class',
}

function sumStats(worn: Item[]): Record<string, number> {
  const totals: Record<string, number> = { AC: worn.reduce((s, i) => s + (i.ac ?? 0), 0) }
  for (const i of worn) {
    // Enchanten står skild från grundstatsen i spelet och läggs ovanpå
    for (const [k, v] of [...Object.entries(i.stats), ...Object.entries(i.enchant_stats ?? {})]) totals[k] = (totals[k] ?? 0) + v
  }
  return totals
}

interface Source { name: string; value: number; enchant?: boolean }

/** Vad varje item och enchant ger av en stat, störst först. Två likadana items blir en rad med ×2. */
function gearSources(worn: Item[], k: string): Source[] {
  const groups = new Map<string, { item: Source; enchant: Source; count: number }>()
  for (const i of worn) {
    const own = (k === 'AC' ? i.ac ?? 0 : 0) + (i.stats[k] ?? 0)
    const ench = i.enchant_stats?.[k] ?? 0
    if (!own && !ench) continue
    // "Enchant Helm: Greater Wisdom" -> "Greater Wisdom": itemet står på raden ovanför
    const enchName = i.enchant_name?.replace(/^Enchant [^:]+:\s*/i, '') || 'Enchant'
    const key = [i.name, own, enchName, ench].join('|')
    const g = groups.get(key)
    if (g) g.count++
    else groups.set(key, { item: { name: i.name, value: own }, enchant: { name: enchName, value: ench, enchant: true }, count: 1 })
  }
  return [...groups.values()]
    .sort((a, b) => (b.item.value + b.enchant.value) * b.count - (a.item.value + a.enchant.value) * a.count)
    .flatMap(({ item, enchant, count }) => [
      { name: count > 1 ? `${item.name} ×${count}` : item.name, value: item.value * count },
      ...(enchant.value ? [{ ...enchant, value: enchant.value * count }] : []),
    ])
}

const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`)
const tone = (v: number) => (v > 0 ? 'gstats__up' : v < 0 ? 'gstats__down' : undefined)

/** Rutan vid en stat: vad den gör och allt som bygger upp siffran. */
function StatSources({ k, total, own = [], gear, after = [], gearOnly }: {
  k: string
  total: number
  own?: Source[]
  gear: Source[]
  after?: Source[]
  gearOnly: boolean
}) {
  const { t, lang } = useI18n()
  const help = statHelp(k, lang)
  const rows = [...own, ...gear, ...after]
  return (
    <div className="tooltip tooltip--compact statsrc">
      <div className="tooltip__title"><span className="tooltip__name">{SHORT[k] ?? k}</span><span>{total}</span></div>
      <div className="statsrc__body">
        {help && <p className="statsrc__help">{help}</p>}
        {rows.length > 0 ? (
          <ul>
            {rows.map((r, n) => (
              <li key={n} className={r.enchant ? 'statsrc__enchant' : undefined}><span>{r.name}</span>{r.value !== 0 && <b>{signed(r.value)}</b>}</li>
            ))}
          </ul>
        ) : <p>{t('armory.sources.none')}</p>}
        {gearOnly && <p className="statsrc__help">{t('armory.sources.gearOnly')}</p>}
      </div>
    </div>
  )
}

/** Händelserna på en statsrad: rutan visas vid musen, på pekskärm med ett tryck. */
function useSources() {
  const { show, hide, tip } = useHoverBox()
  const bind = (props: Parameters<typeof StatSources>[0]) => {
    const open = (e: MouseEvent<HTMLElement>) =>
      show(props.k, <StatSources {...props} />, e.currentTarget, e.currentTarget.closest('.gstats'))
    return {
      onMouseEnter: (e: MouseEvent<HTMLElement>) => { if (canHover()) open(e) },
      onMouseLeave: () => { if (canHover()) hide() },
      onClick: (e: MouseEvent<HTMLElement>) => { if (!canHover()) open(e) },
    }
  }
  return { bind, tip }
}

/**
 * Statsrutan. Med compare (önskeset) visas skillnaden mot det karaktären har på sig nu. Med base
 * (ras + klass + bonuspoäng, och rasens resistenser) visas raderna som grund + gear, och då
 * räknas även traiten med (+5 % på ett attribut). Points (bonuspoängen) är redan med i base och
 * behövs bara för att visas för sig i källistan.
 */
export function BonusPanel({ worn, compare, base, points, trait }: {
  worn: Item[]
  compare?: Item[]
  base?: Record<string, number> | null
  points?: unknown
  trait?: string | null
}) {
  const { t } = useI18n()
  const sources = useSources()
  const placed: Record<string, number | undefined> = cleanPoints(points)
  const totals = sumStats(worn)
  const before = compare ? sumStats(compare) : null
  // Procenten räknas på hela summan, så utan grundstats går den inte att visa rätt
  const boosted = base ? cleanTrait(trait) : null
  const bonus = (k: string, gear: number) => (k === boosted ? traitBonus((base?.[k] ?? 0) + gear) : 0)
  const cell = (k: string) => {
    const gear = totals[k] ?? 0
    const own = base?.[k]
    const extra = bonus(k, gear)
    const v = gear + (own ?? 0) + extra
    const old = before?.[k] ?? 0
    const diff = before ? gear + extra - old - bonus(k, old) : 0
    const mine = own == null ? [] : k.startsWith('SV_') ? [{ name: t('armory.sources.race'), value: own }] : [
      { name: t('armory.base.base'), value: own - (placed[k] ?? 0) },
      ...(placed[k] ? [{ name: t('armory.sources.points'), value: placed[k] }] : []),
    ]
    const after = k === boosted && extra ? [{ name: `${TRAITS[boosted]} (+5 %)`, value: extra }] : []
    const hover = sources.bind({
      k, total: v, own: mine, gear: gearSources(worn, k), after, gearOnly: !base || (VITALS as readonly string[]).includes(k),
    })
    return (
      <div key={k} className="gstats__row" {...hover}>
        <dt>{SHORT[k] ?? k}</dt>
        <dd className={tone(gear)}>
          {diff !== 0 && <small className={`gstats__diff ${diff > 0 ? 'gstats__up' : 'gstats__down'}`}>{diff > 0 ? `+${diff}` : diff}</small>}
          {v}
        </dd>
      </div>
    )
  }
  return (
    <div className="panel gstats">
      <dl className="gstats__vitals">{VITALS.map(cell)}</dl>
      <h2 className="gstats__head">{t('armory.stats')}</h2>
      <div className="gstats__grid">{ATTRS.map((col) => <dl key={col[0]}>{col.map(cell)}</dl>)}</div>
      <h2 className="gstats__head">{t('armory.resists')}</h2>
      <div className="gstats__grid">{RESISTS.map((col) => <dl key={col[0]}>{col.map(cell)}</dl>)}</div>
      <small className="bonus__note">
        {t(compare ? 'armory.sets.bonusNote' : 'armory.bonusNote', { count: worn.length })}
        {base && ` ${t('armory.stats.withBase')}`}
        {boosted && ` ${t('armory.stats.trait', { trait: TRAITS[boosted], n: bonus(boosted, totals[boosted] ?? 0), attr: boosted })}`}
      </small>
      {sources.tip}
    </div>
  )
}

/**
 * Kort version för startsidans karaktärsblad: Health, Mana och AC alltid, sedan bara de
 * attribut och resistenser som gearen faktiskt ger. Hela rutan finns i Armory.
 */
export function GearSummary({ worn }: { worn: Item[] }) {
  const { t } = useI18n()
  const sources = useSources()
  const totals = sumStats(worn)
  const extra = [...ATTRS.flat(), ...RESISTS.flat(), 'END'].filter((k) => (totals[k] ?? 0) !== 0)
  const cell = (k: string) => {
    const v = totals[k] ?? 0
    return (
      <div key={k} className="gstats__row" {...sources.bind({ k, total: v, gear: gearSources(worn, k), gearOnly: true })}>
        <dt>{k === 'AC' ? 'AC' : SHORT[k] ?? k}</dt>
        <dd className={tone(v)}>{signed(v)}</dd>
      </div>
    )
  }
  return (
    <div className="gstats gsum">
      <dl className="gsum__vitals">{(['HP', 'MANA', 'AC'] as const).map(cell)}</dl>
      {extra.length > 0 && <dl className="gsum__extra">{extra.map(cell)}</dl>}
      <small className="bonus__note">{t('armory.bonusNote', { count: worn.length })}</small>
      {sources.tip}
    </div>
  )
}
