// Grundstats i Armory: rasens och klassens värden plus de 10 bonuspoäng spelaren placerar när
// karaktären skapas, och traiten som höjer ett attribut med 5 %. Siffrorna kommer från wikins Character Planner (lib/basestats.ts).
import { useState } from 'react'
import {
  ATTRS, BONUS_POINTS, RACES, TRAITS, baseStats, canAdd, cleanPoints, cleanTrait, comboKnown, pointsUsed, raceCode,
  withPoints, type Attr, type StatPoints,
} from '../lib/basestats'
import { useI18n } from '../lib/i18n'
import { WIKI_HOME } from '../lib/wiki'

// Wizards klassbonus, traits och rasernas resistenser
const VARNAROK = 'https://varnarok.games/monsters-and-memories/resources/traits'

export function BaseStatsPanel({ race, cls, points, trait, editable, onSave }: {
  race: string | null
  cls: string | null
  points: unknown
  trait: string | null
  editable: boolean
  onSave: (p: StatPoints, trait: Attr | null) => Promise<string | null>
}) {
  const { t } = useI18n()
  const saved = { points: cleanPoints(points), trait: cleanTrait(trait) }
  const [draft, setDraft] = useState<{ points: StatPoints; trait: Attr | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { points: p, trait: chosen } = draft ?? saved
  const b = baseStats(race, cls)

  if (!b) {
    const code = raceCode(race)
    const why = !race || !cls
      ? t('armory.base.needRaceClass')
      : code ? t('armory.base.noData', { race: RACES[code] }) : t('armory.base.unknownRace', { race })
    return <div className="panel basestats"><p className="note">{why}</p></div>
  }

  const left = BONUS_POINTS - pointsUsed(p)
  const total = withPoints(b, p)
  const change = (a: Attr, d: number) => {
    const next = { ...p, [a]: Math.max(0, (p[a] ?? 0) + d) }
    if (!next[a]) delete next[a]
    setDraft({ points: next, trait: chosen })
  }
  async function save() {
    setBusy(true)
    setError(null)
    const err = await onSave(p, chosen)
    setBusy(false)
    if (err) setError(err)
    else setDraft(null)
  }

  return (
    <details className="panel basestats" open={draft !== null || undefined}>
      <summary>
        {t('armory.base.title')}
        <small>{left > 0 ? t('armory.base.left', { n: left }) : t('armory.base.allPlaced')}</small>
      </summary>
      {!comboKnown(race, cls) && <p className="warn">{t('armory.base.badCombo')}</p>}
      {error && <div className="alert" role="alert">{error}</div>}
      <table className="basestats__table">
        <thead>
          <tr>
            <th scope="col">{t('armory.base.attr')}</th>
            <th scope="col">{t('armory.base.base')}</th>
            <th scope="col">{t('armory.base.points')}</th>
            <th scope="col">{t('armory.base.total')}</th>
          </tr>
        </thead>
        <tbody>
          {ATTRS.map((a) => (
            <tr key={a}>
              <th scope="row">{a}</th>
              <td>{b.base[a]}</td>
              <td className="basestats__points">
                {editable && (
                  <button type="button" className="btn btn--small btn--ghost" aria-label={t('armory.base.minus', { attr: a })}
                    disabled={busy || !p[a]} onClick={() => change(a, -1)}>−</button>
                )}
                <span>{p[a] ?? 0}</span>
                {editable && (
                  <button type="button" className="btn btn--small btn--ghost" aria-label={t('armory.base.plus', { attr: a })}
                    disabled={busy || !canAdd(b, p, a)} onClick={() => change(a, 1)}>+</button>
                )}
              </td>
              <td title={t('armory.base.capHint', { cap: b.cap[a] })}>{total[a]} <small>/ {b.cap[a]}</small></td>
            </tr>
          ))}
        </tbody>
      </table>
      <label className="basestats__trait">
        <span>{t('armory.base.trait')}</span>
        {editable ? (
          <select value={chosen ?? ''} disabled={busy} onChange={(e) => setDraft({ points: p, trait: cleanTrait(e.target.value) })}>
            <option value="">{t('armory.base.noTrait')}</option>
            {ATTRS.map((a) => <option key={a} value={a}>{`${TRAITS[a]} (+5 % ${a})`}</option>)}
          </select>
        ) : <span>{chosen ? `${TRAITS[chosen]} (+5 % ${chosen})` : t('armory.base.noTrait')}</span>}
      </label>
      {editable && draft !== null && (
        <div className="actions">
          <button type="button" className="btn btn--small btn--primary" disabled={busy} onClick={save}>{t('common.save')}</button>
          <button type="button" className="btn btn--small btn--ghost" disabled={busy} onClick={() => setDraft(null)}>{t('common.cancel')}</button>
        </div>
      )}
      <small className="wiki-credit">
        {t('armory.base.source')} <a href={`${WIKI_HOME}/character-planner`} target="_blank" rel="noreferrer">Monsters and Memories Wiki</a>
        {' · '}<a href={VARNAROK} target="_blank" rel="noreferrer">Varnarok Games</a>
      </small>
    </details>
  )
}
