// Bossar som summonas med items. Överst en ruta per boss med antalet summons; klickar man på en öppnas
// vem som har vilka delar och vad som saknas (#/bossar/:id). Gäster bockar i sina egna karaktärer, redaktörer alla.
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AllyEditor, BossEditor, SummonForm } from '../components/BossForms'
import { ClassIcon } from '../components/ClassIcon'
import { useItemHover } from '../components/ItemHover'
import { ItemIcon } from '../components/ItemTooltip'
import { WikiCredit } from '../components/Wiki'
import { useAuth } from '../lib/auth'
import { finishedReady, missingForNext, qtyOf, setsReady, splitLoot, summonsReady, undoSummon, useBosses, type Bearer, type Boss, type BossKill, type BossPart, type ChapterRef, type Qty } from '../lib/bossar'
import { useI18n } from '../lib/i18n'
import { formatDay } from '../lib/kronikan'
import { indexAsItem, indexByName, type WikiIndexItem } from '../lib/wikiindex'

/** Målade porträtt för bossarna vi känner till; nya bossar visas utan bild. */
const PORTRAITS: Record<string, string> = {
  Ghostodon: 'ghostodon',
  'Skyseer Illya': 'skyseer-illya',
  'Pustulax the Avatar of Plagues': 'pustulax',
  'Bone Construct': 'bone-construct',
}

export function Bossar() {
  const { id } = useParams()
  const { access, canEdit } = useAuth()
  const { data, error, reload, setQty } = useBosses()
  const { t } = useI18n()
  const [open, setOpen] = useState<'boss' | 'guild' | null>(null)
  // Redaktören bockar i åt en person i taget, samma i alla bossar
  const [picked, setPicked] = useState('')
  const guest = access === 'guest'
  const mayEdit = (b: Bearer) => canEdit || (guest && b.kind === 'guest' && b.mine)

  const qty = qtyOf(data?.holdings ?? [])
  const boss = data?.bosses.find((b) => b.id === id)
  const partsOf = (b: Boss) => data?.parts.filter((p) => p.boss_id === b.id) ?? []

  // På en låg skärm hamnar den öppnade bossen nedanför rutorna: rulla dit, annars ser klicket ut att inte göra något
  const detail = useRef<HTMLDivElement>(null)
  const shown = boss?.id
  useEffect(() => {
    const el = detail.current
    if (shown && el && el.getBoundingClientRect().top > window.innerHeight * 0.6) el.scrollIntoView()
  }, [shown])
  const [before, after] = t('bossar.noCharacters', { guests: '|' }).split('|')

  return (
    <div className="page bosses">
      <div className="results__head">
        <h1 className="page-title">{t('bossar.title')}</h1>
        {canEdit && data && !open && (
          <div className="bosses__actions">
            <button type="button" className="btn" onClick={() => setOpen('guild')}>{t('bossar.guild')}</button>
            <button type="button" className="btn" onClick={() => setOpen('boss')}>{t('bossar.new')}</button>
          </div>
        )}
      </div>
      <p className="help-intro">{t(canEdit || guest ? 'bossar.intro' : 'bossar.introRead')}</p>
      {guest && data && !data.roster.some((b) => b.mine) && (
        <p className="note">{before}<Link to="/gaster">{t('nav.guests')}</Link>{after}</p>
      )}
      {error && <div className="alert" role="alert">{error}</div>}
      {open === 'guild' && (
        <div className="panel">
          <AllyEditor onClose={() => setOpen(null)} onSaved={async (id) => { await reload(); if (id) setPicked(id) }} />
        </div>
      )}
      {open === 'boss' && data && (
        <div className="panel">
          <BossEditor boss={null} parts={[]} position={data.bosses.length + 1} onCancel={() => setOpen(null)}
            onDone={async () => { await reload(); setOpen(null) }} />
        </div>
      )}
      {!data ? (
        !error && <div className="panel empty">{t('common.loading')}</div>
      ) : (
        <>
          {data.bosses.length === 0 && <div className="panel empty">{t('bossar.empty')}</div>}
          <ul className="boss-tiles">
            {data.bosses.map((b) => (
              <li key={b.id}><BossTile boss={b} ready={summonsReady(b, partsOf(b), data.roster, qty)} current={b.id === boss?.id} /></li>
            ))}
          </ul>
          {boss && (
            <div ref={detail} className="boss-detail">
              {canEdit && <PersonPicker roster={data.roster} value={picked} onChange={setPicked} />}
              <BossCard key={boss.id} boss={boss} parts={partsOf(boss)} roster={data.roster} picked={picked} qty={qty}
                chapters={data.chapters} canEdit={canEdit} mayEdit={mayEdit} onQty={setQty} reload={reload} />
            </div>
          )}
          {data.bosses.length > 0 && <KillLog kills={boss ? data.kills.filter((k) => k.boss_id === boss.id) : data.kills} bosses={data.bosses} chapters={data.chapters} canEdit={canEdit} reload={reload} />}
        </>
      )}
    </div>
  )
}

/** Översiktens ruta: bild, namn och antal summons. Klick på den öppna bossen stänger den. */
function BossTile({ boss, ready, current }: { boss: Boss; ready: number; current: boolean }) {
  const { t } = useI18n()
  const portrait = PORTRAITS[boss.name]
  return (
    <Link to={current ? '/bossar' : `/bossar/${boss.id}`} className={`boss-tile${current ? ' is-active' : ''}`} aria-current={current || undefined}>
      <img className="boss__portrait" src={`${import.meta.env.BASE_URL}${portrait ? `bilder/bossar/${portrait}` : 'ui/ikon-bossar'}.webp`} alt="" />
      <span className="boss-tile__name">{boss.name}</span>
      <span className={`boss-tile__ready${ready ? ' is-ready' : ''}`}><b>{ready}</b> {t(ready === 1 ? 'bossar.tile.one' : 'bossar.tile.many')}</span>
    </Link>
  )
}

/** Vem redaktören bockar i åt. Ens egna karaktärer står redan i tabellen. */
function PersonPicker({ roster, value, onChange }: { roster: Bearer[]; value: string; onChange: (id: string) => void }) {
  const { t } = useI18n()
  const groups = ([['char', 'bossar.for.gang'], ['guest', 'nav.guests'], ['ally', 'bossar.guild']] as const)
    .map(([kind, label]) => ({ label, people: roster.filter((b) => b.kind === kind && !(b.mine && (b.is_main || kind === 'guest'))) }))
    .filter((g) => g.people.length > 0)
  if (groups.length === 0) return null
  return (
    <label className="field bosses__for"><span>{t('bossar.for')}</span>
      <select value={roster.some((b) => b.id === value) ? value : ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('bossar.for.none')}</option>
        {groups.map((g) => (
          <optgroup key={g.label} label={t(g.label)}>
            {g.people.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  )
}

function BossCard({ boss, parts, roster, picked, qty, chapters, canEdit, mayEdit, onQty, reload }: {
  boss: Boss
  parts: BossPart[]
  roster: Bearer[]
  picked: string
  qty: Qty
  chapters: ChapterRef[]
  canEdit: boolean
  mayEdit: (b: Bearer) => boolean
  onQty: (part: string, b: Bearer, qty: number) => void
  reload: () => Promise<void>
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState<'summon' | 'combine' | 'edit' | null>(null)
  const close = async () => {
    await reload()
    setOpen(null)
  }

  if (open === 'edit') {
    return (
      <section className="panel boss">
        <BossEditor boss={boss} parts={parts} position={boss.position} onDone={close} onCancel={() => setOpen(null)} />
      </section>
    )
  }

  const sets = setsReady(boss, parts, roster, qty)
  const ready = sets + finishedReady(parts, roster, qty)
  const missing = missingForNext(boss, parts, roster, qty)
  const holds = (b: Bearer) => parts.some((p) => qty(p.id, b.id) > 0)
  // Bara ens egna karaktärer (och den man bockar i åt) är kolumner. Övriga står som namn på raden, så att
  // tabellen är lika smal med tre spelare som med hela guilden.
  const cols = roster.filter((b) => b.id === picked || (b.mine && (b.is_main || b.kind === 'guest' || holds(b))))
  const others = roster.filter((b) => !cols.includes(b))
  const whoLabel = t(cols.length ? 'bossar.others' : 'bossar.holders')
  const noPlayer = boss.rule === 'distinct' ? roster.filter((b) => !b.has_player && holds(b)).map((b) => b.name) : []
  const portrait = PORTRAITS[boss.name]

  return (
    <section className="panel boss" aria-labelledby={`boss-${boss.id}`}>
      <div className="boss__head">
        {portrait && <img className="boss__portrait" src={`${import.meta.env.BASE_URL}bilder/bossar/${portrait}.webp`} alt="" />}
        <div className="boss__title">
          <h2 id={`boss-${boss.id}`}>{boss.wiki_url ? <a href={boss.wiki_url} target="_blank" rel="noreferrer">{boss.name}</a> : boss.name}</h2>
          <p>{[boss.zone, boss.group_size && t('bossar.size', { n: boss.group_size })].filter(Boolean).join(' · ')}</p>
        </div>
        <strong className={`boss__ready${ready ? ' is-ready' : ''}`} role="status">
          {ready === 0 ? t('bossar.ready.0') : ready === 1 ? t('bossar.ready.1') : t('bossar.ready.n', { n: ready })}
        </strong>
      </div>
      <p className="boss__note">{t(`bossar.rule.${boss.rule}`)}{boss.note && ` ${boss.note}`}</p>

      <div className="boss__scroll">
        <table className="boss-table">
          <thead>
            <tr>
              <th scope="col">{t('bossar.part')}</th>
              {cols.map((b) => (
                <th key={b.id} scope="col" className={b.mine ? 'is-mine' : undefined}>
                  <ClassIcon code={b.class} size={28} />
                  <span>{b.name}</span>
                  {b.kind !== 'char' && <small>{t(b.kind === 'guest' ? 'bossar.guest' : 'bossar.ally')}</small>}
                </th>
              ))}
              <th scope="col" className="boss-table__who">{whoLabel}</th>
              <th scope="col">{t('bossar.total')}</th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p) => {
              const total = roster.reduce((n, b) => n + qty(p.id, b.id), 0)
              const who = others.filter((b) => qty(p.id, b.id) > 0)
                .map((b) => (p.is_unique ? b.name : `${b.name}\u00a0(${qty(p.id, b.id)})`)).join(', ')
              const tags = [p.qty > 1 && t('bossar.perSummon', { n: p.qty }), p.completes && t('bossar.completes'), p.tradeable && t('bossar.tradeable')].filter(Boolean)
              return (
                <tr key={p.id} className={p.completes ? 'is-finished' : undefined}>
                  <th scope="row">
                    <div className="boss-part">
                      <ItemIcon src={p.wiki_icon} size="sm" />
                      <div>
                        {p.wiki_url ? <a href={p.wiki_url} target="_blank" rel="noreferrer">{p.name}</a> : p.name}
                        {tags.length > 0 && <small className="boss-part__tags">{tags.join(' · ')}</small>}
                        {p.dropped_by && <small>{p.completes ? p.dropped_by : t('bossar.from', { src: p.dropped_by })}</small>}
                        {who && <small className="boss-part__who">{whoLabel}: {who}</small>}
                      </div>
                    </div>
                  </th>
                  {cols.map((b) => <td key={b.id}><Cell part={p} bearer={b} n={qty(p.id, b.id)} editable={mayEdit(b)} onQty={onQty} /></td>)}
                  <td className="boss-table__who">{who || '–'}</td>
                  <td className={`boss-table__total${total < p.qty && !p.completes ? ' is-short' : ''}`}>{total}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {(missing.parts.length > 0 || missing.tooFewPlayers) && (
        <p className="boss__missing">
          {missing.tooFewPlayers ? t('bossar.next.players') : (
            <>
              <b>{missing.bearer ? t('bossar.next.bearer', { name: missing.bearer.name }) : t(ready ? 'bossar.next.more' : 'bossar.next.first')}</b>{' '}
              {missing.parts.map((m) => (m.n > 1 ? `${m.n} ${m.part.name}` : m.part.name)).join(', ')}
            </>
          )}
        </p>
      )}
      {noPlayer.length > 0 && canEdit && <p className="note">{t('bossar.playerUnknown', { names: noPlayer.join(', ') })}</p>}

      {open ? (
        <SummonForm key={open} mode={open} boss={boss} parts={parts} roster={roster} qty={qty} chapters={chapters} onDone={close} onCancel={() => setOpen(null)} />
      ) : canEdit && (
        <div className="actions">
          <button type="button" className="btn btn--primary" disabled={ready === 0} onClick={() => setOpen('summon')}>{t('bossar.summon')}</button>
          {parts.some((p) => p.completes) && <button type="button" className="btn" disabled={sets === 0} onClick={() => setOpen('combine')}>{t('bossar.combine')}</button>}
          <button type="button" className="btn btn--ghost" onClick={() => setOpen('edit')}>{t('bossar.edit')}</button>
        </div>
      )}
    </section>
  )
}

/** UNIQUE-delar är en bock, andra ett antal. */
function Cell({ part, bearer, n, editable, onQty }: {
  part: BossPart
  bearer: Bearer
  n: number
  editable: boolean
  onQty: (part: string, b: Bearer, qty: number) => void
}) {
  const { t } = useI18n()
  const names = { part: part.name, name: bearer.name }
  if (!editable) return <span className={`boss-cell${n ? ' is-on' : ''}`}>{part.is_unique ? (n ? '✓' : '–') : n || '–'}</span>
  if (part.is_unique) {
    return (
      <button type="button" role="checkbox" aria-checked={n > 0} aria-label={t('bossar.has', names)}
        className={`boss-cell boss-cell--btn${n ? ' is-on' : ''}`} onClick={() => onQty(part.id, bearer, n ? 0 : 1)}>
        {n ? '✓' : ''}
      </button>
    )
  }
  return (
    <span className={`boss-count${n ? ' is-on' : ''}`}>
      <button type="button" aria-label={t('bossar.less', names)} disabled={n === 0} onClick={() => onQty(part.id, bearer, n - 1)}>−</button>
      <b>{n}</b>
      <button type="button" aria-label={t('bossar.more', names)} disabled={n >= 999} onClick={() => onQty(part.id, bearer, n + 1)}>+</button>
    </span>
  )
}

function KillLog({ kills, bosses, chapters, canEdit, reload }: {
  kills: BossKill[]
  bosses: Boss[]
  chapters: ChapterRef[]
  canEdit: boolean
  reload: () => Promise<void>
}) {
  const { t } = useI18n()
  const [error, setError] = useState<string | null>(null)

  // Loggen sparar bara namnen; ikon, länk och stats kommer ur wikiindexet. Utan det (t.ex. utloggad) visas namnen som text
  const { bind, tip } = useItemHover()
  const [items, setItems] = useState<Map<string, WikiIndexItem>>(new Map())
  const names = [...new Set(kills.flatMap((k) => (k.loot ? [...k.loot.split('\n').map((s) => s.trim()), ...splitLoot(k.loot, () => false)] : [])))].join('\n')
  useEffect(() => {
    if (!names) return
    let stale = false
    indexByName(names.split('\n')).then((m) => { if (!stale) setItems(m) }, () => {})
    return () => { stale = true }
  }, [names])

  async function undo(k: BossKill, name: string) {
    if (!confirm(t('bossar.log.undoConfirm', { name }))) return
    setError(await undoSummon(k.id))
    await reload()
  }

  return (
    <section className="panel">
      <h2 className="panel-title">{t('bossar.log')}</h2>
      {error && <div className="alert" role="alert">{error}</div>}
      {kills.length === 0 ? <p className="note">{t('bossar.log.empty')}</p> : (
        <ul className="boss-log">
          {kills.map((k) => {
            const name = bosses.find((b) => b.id === k.boss_id)?.name ?? '?'
            const chapter = chapters.find((c) => c.id === k.chapter_id)
            const from = [...new Set(k.used.map((u) => u.who).filter(Boolean))].join(', ')
            return (
              <li key={k.id}>
                <div>
                  <strong>{name}</strong> <span className="boss-log__date">{formatDay(k.killed_on)}</span>
                  {k.participants.length > 0 && <div>{k.participants.join(', ')}</div>}
                  {k.loot && (
                    <div className="boss-loot">
                      {t('bossar.log.loot')}
                      {splitLoot(k.loot, (n) => items.has(n)).map((n, i) => {
                        const w = items.get(n)
                        if (!w) return <span key={i}>{n}</span>
                        return (
                          <a key={i} href={w.url} target="_blank" rel="noreferrer" {...bind(indexAsItem(w, ''))}>
                            <ItemIcon src={w.icon} slot={w.slots[0]} size="sm" />{n}
                          </a>
                        )
                      })}
                    </div>
                  )}
                  <small>
                    {from && t('bossar.log.used', { names: from })}
                    {chapter && <>{from && ' · '}<Link to={`/kronikan/${chapter.id}`}>{chapter.title}</Link></>}
                  </small>
                </div>
                {canEdit && <button type="button" className="btn btn--ghost btn--small" onClick={() => undo(k, name)}>{t('bossar.log.undo')}</button>}
              </li>
            )
          })}
        </ul>
      )}
      {items.size > 0 && <WikiCredit />}
      {tip}
    </section>
  )
}
