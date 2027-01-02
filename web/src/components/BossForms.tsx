// Formulären på bossidan: registrera en summon (eller kombinera delarna), redigera en boss och
// guildmedlemmarna som inte har konto.
import { useCallback, useEffect, useState } from 'react'
import { BOSS_RULES, checkUse, combine, deleteAlly, deleteBoss, joinLoot, loadAllies, relogNames, saveAlly, saveBoss, suggestUse, summon, type Ally, type Bearer, type Boss, type BossDraft, type BossPart, type ChapterRef, type PartDraft, type Qty, type UsedPart } from '../lib/bossar'
import { CLASSES } from '../lib/constants'
import { useI18n } from '../lib/i18n'
import { formatDay } from '../lib/kronikan'
import { fetchWikiItem, findExact, type WikiHit } from '../lib/wiki'
import { Icon } from './Icon'
import { ItemIcon } from './ItemTooltip'
import { WikiSearch } from './Wiki'

/** Dagens datum som ÅÅÅÅ-MM-DD i datorns egen tidszon. */
const today = () => new Date().toLocaleDateString('sv-SE')

export function SummonForm({ mode, boss, parts, roster, qty, chapters, onDone, onCancel }: {
  mode: 'summon' | 'combine'
  boss: Boss
  parts: BossPart[]
  roster: Bearer[]
  qty: Qty
  chapters: ChapterRef[]
  onDone: () => Promise<void>
  onCancel: () => void
}) {
  const { t } = useI18n()
  const [use, setUse] = useState<UsedPart[]>(() =>
    (mode === 'summon' ? suggestUse(boss, parts, roster, qty, true) : null) ?? suggestUse(boss, parts, roster, qty, false) ?? [])
  const names = (ids: string[]) => roster.filter((b) => ids.includes(b.id)).map((b) => b.name)
  const [who, setWho] = useState<string[]>(() => names(use.map((u) => u.id)))
  const [others, setOthers] = useState('')
  const [date, setDate] = useState(today)
  const [loot, setLoot] = useState<{ name: string; icon: string | null }[]>([])
  // Det som står i sökrutan men inte lagts till; följer med när man sparar
  const [lootText, setLootText] = useState('')
  const [chapter, setChapter] = useState<string | null>(() => chapters.find((c) => c.played_on === today())?.id ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const finished = use.length === 1 && parts.some((p) => p.id === use[0].part && p.completes)
  const shown = parts.filter((p) => p.completes === finished)
  const done = parts.find((p) => p.completes)
  const problem = checkUse(boss, parts, roster, use)
  const relog = mode === 'summon' ? relogNames(roster, use) : []

  function put(p: BossPart, b: Bearer, n: number, alone: boolean) {
    const rest = use.filter((u) => u.part !== p.id || (!alone && u.id !== b.id))
    setUse(n > 0 ? [...rest, { part: p.id, kind: b.kind, id: b.id, qty: n }] : rest)
    if (n > 0 && !who.includes(b.name)) setWho([...who, b.name])
  }

  async function addLoot(hit: WikiHit) {
    // En inklistrad wikilänk har bara id:t, så namn och ikon hämtas
    if (hit.name !== hit.id) {
      setLoot((l) => [...l, { name: hit.name, icon: hit.icon }])
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { item, wiki } = await fetchWikiItem(hit.id)
      setLoot((l) => [...l, { name: item.name, icon: wiki.icon }])
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  async function submit() {
    setBusy(true)
    setError(null)
    // Det skrivna får wikins stavning om namnet finns där; utan svar sparas det som det står
    const typed = mode === 'summon' && lootText.trim() ? (await findExact(lootText).catch(() => null))?.name ?? lootText.trim() : ''
    const dropped = joinLoot([...loot.map((l) => l.name), typed].filter(Boolean))
    // Den färdiga delen hamnar hos den vars låsta delar gick åt (annars den första)
    const locked = use.find((u) => parts.some((p) => p.id === u.part && !p.tradeable)) ?? use[0]
    const extra = others.split(',').map((s) => s.trim()).filter(Boolean)
    const err = mode === 'combine'
      ? await combine(boss, use, locked)
      : await summon(boss, use, { date, participants: [...new Set([...who, ...extra])], loot: dropped, chapter })
    if (err) {
      setError(err)
      setBusy(false)
      return
    }
    await onDone()
  }

  return (
    <form className="boss-form" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <h3 className="panel-title">
        {mode === 'combine' ? t('bossar.form.combineTitle', { name: done?.name ?? '' }) : t('bossar.form.summonTitle', { name: boss.name })}
      </h3>
      <div className="field">
        <span>{t('bossar.form.whose')}</span>
        {shown.map((p) => (
          <div key={p.id} className="boss-use" role="group" aria-label={p.name}>
            <span className="boss-use__part">{p.name}{p.qty > 1 && ` ×${p.qty}`}</span>
            <div className="chips">
              {roster.filter((b) => qty(p.id, b.id) > 0).map((b) => {
                const n = use.find((u) => u.part === p.id && u.id === b.id)?.qty ?? 0
                return p.qty === 1 ? (
                  <button key={b.id} type="button" className={`chip${n ? ' is-active' : ''}`} aria-pressed={n > 0} onClick={() => put(p, b, 1, true)}>{b.name}</button>
                ) : (
                  <label key={b.id} className="boss-use__n">
                    {b.name}
                    <input type="number" min={0} max={qty(p.id, b.id)} value={n}
                      onChange={(e) => put(p, b, Math.max(0, Math.min(qty(p.id, b.id), Math.floor(Number(e.target.value)) || 0)), false)} />
                  </label>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      {problem && <p className="boss-problem" role="status">{t(`bossar.problem.${problem}`)}</p>}
      {relog.length > 0 && <p className="note">{t('bossar.relog', { names: relog.join(', ') })}</p>}

      {mode === 'summon' && (
        <>
          <div className="field">
            <span>{t('bossar.form.who')}</span>
            <div className="chips">
              {roster.map((b) => {
                const on = who.includes(b.name)
                return (
                  <button key={b.id} type="button" className={`chip${on ? ' is-active' : ''}`} aria-pressed={on}
                    onClick={() => setWho(on ? who.filter((n) => n !== b.name) : [...who, b.name])}>{b.name}</button>
                )
              })}
            </div>
          </div>
          <div className="form">
            <label className="field"><span>{t('bossar.form.others')}</span><input value={others} onChange={(e) => setOthers(e.target.value)} placeholder={t('bossar.form.othersHint')} /></label>
            <label className="field"><span>{t('bossar.form.date')}</span>
              <input type="date" required value={date} onChange={(e) => {
                setDate(e.target.value)
                setChapter(chapters.find((c) => c.played_on === e.target.value)?.id ?? null)
              }} />
            </label>
            {chapters.length > 0 && (
              <label className="field"><span>{t('bossar.form.chapter')}</span>
                <select value={chapter ?? ''} onChange={(e) => setChapter(e.target.value || null)}>
                  <option value="">{t('bossar.form.noChapter')}</option>
                  {chapters.map((c) => <option key={c.id} value={c.id}>{formatDay(c.played_on)}: {c.title}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="field" role="group" aria-label={t('bossar.form.loot')}>
            <span>{t('bossar.form.loot')}</span>
            {loot.length > 0 && (
              <ul className="boss-loot">
                {loot.map((l, i) => (
                  <li key={i}>
                    <ItemIcon src={l.icon} size="sm" />
                    {l.name}
                    <button type="button" className="icon-btn" aria-label={t('bossar.form.lootRemove', { name: l.name })}
                      onClick={() => setLoot(loot.filter((_, j) => j !== i))}><Icon name="stang" size={14} /></button>
                  </li>
                ))}
              </ul>
            )}
            <WikiSearch onPick={addLoot} busy={busy} many={{ onText: setLootText }} />
          </div>
        </>
      )}
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="actions">
        <button className="btn btn--primary" disabled={busy || problem !== null}>
          {busy ? t('bossar.form.saving') : mode === 'combine' ? t('bossar.form.saveCombine') : t('bossar.form.save')}
        </button>
        <button type="button" className="btn btn--ghost" onClick={onCancel}>{t('common.cancel')}</button>
      </div>
    </form>
  )
}

const blankPart: PartDraft = { name: '', qty: 1, is_unique: false, tradeable: false, completes: false, dropped_by: null, wiki_url: null, wiki_icon: null }

export function BossEditor({ boss, parts, position, onDone, onCancel }: {
  /** null = ny boss */
  boss: Boss | null
  parts: BossPart[]
  position: number
  onDone: () => Promise<void>
  onCancel: () => void
}) {
  const { t } = useI18n()
  const [d, setD] = useState<BossDraft>(() => boss
    ? { name: boss.name, zone: boss.zone, group_size: boss.group_size, rule: boss.rule, note: boss.note }
    : { name: '', zone: null, group_size: null, rule: 'shared', note: null })
  const [list, setList] = useState<PartDraft[]>(() => parts.map(({ boss_id: _b, position: _p, ...p }) => p))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const edit = (i: number, v: Partial<PartDraft>) => setList((l) => l.map((p, j) => (j === i ? { ...p, ...v } : p)))

  /** Wikin vet om delen är UNIQUE eller NODROP och var den droppar. */
  async function addFromWiki(hit: WikiHit) {
    setBusy(true)
    setError(null)
    try {
      const { item, wiki } = await fetchWikiItem(hit.id)
      const flags = item.flags.map((f) => f.toUpperCase().replace(/\s/g, ''))
      const from = (wiki.droppedBy ?? []).slice(0, 3).map((s) => [s.npc, s.zone].filter(Boolean).join(', ')).join('; ')
      setList((l) => [...l, {
        ...blankPart, name: item.name, is_unique: flags.includes('UNIQUE'), tradeable: !flags.includes('NODROP'),
        dropped_by: from.slice(0, 200) || null, wiki_url: wiki.url, wiki_icon: wiki.icon,
      }])
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  async function submit() {
    setBusy(true)
    setError(null)
    const err = await saveBoss(boss?.id ?? null, d, list.filter((p) => p.name.trim()), parts, position)
    if (err) {
      setError(err)
      setBusy(false)
      return
    }
    await onDone()
  }

  async function remove() {
    if (!boss || !confirm(t('bossar.editor.deleteConfirm', { name: boss.name }))) return
    const err = await deleteBoss(boss.id)
    if (err) setError(err)
    else await onDone()
  }

  return (
    <div className="boss-form">
      <h2 className="panel-title">{boss ? t('bossar.editor.title', { name: boss.name }) : t('bossar.new')}</h2>
      <form id={`boss-${boss?.id ?? 'ny'}`} onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="form">
          <label className="field"><span>{t('bossar.editor.name')}</span><input required maxLength={80} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
          <label className="field"><span>{t('bossar.editor.zone')}</span><input maxLength={80} value={d.zone ?? ''} onChange={(e) => setD({ ...d, zone: e.target.value || null })} /></label>
          <label className="field field--narrow"><span>{t('bossar.editor.size')}</span><input type="number" min={1} max={100} value={d.group_size ?? ''} onChange={(e) => setD({ ...d, group_size: Number(e.target.value) || null })} /></label>
          <label className="field field--wide"><span>{t('bossar.editor.rule')}</span>
            <select value={d.rule} onChange={(e) => setD({ ...d, rule: e.target.value as BossDraft['rule'] })}>
              {BOSS_RULES.map((r) => <option key={r} value={r}>{t(`bossar.rule.${r}`)}</option>)}
            </select>
          </label>
          <label className="field field--wide"><span>{t('bossar.editor.note')}</span><textarea rows={2} maxLength={1000} value={d.note ?? ''} onChange={(e) => setD({ ...d, note: e.target.value || null })} /></label>
        </div>

        <h3 className="panel-title">{t('bossar.editor.parts')}</h3>
        {list.map((p, i) => (
          <div key={p.id ?? `ny-${i}`} className="boss-edit">
            <ItemIcon src={p.wiki_icon} size="sm" />
            <div className="form">
              <label className="field"><span>{t('bossar.editor.name')}</span><input required maxLength={120} value={p.name} onChange={(e) => edit(i, { name: e.target.value })} /></label>
              <label className="field field--narrow"><span>{t('bossar.editor.qty')}</span><input type="number" required min={1} max={100} value={p.qty || ''} onChange={(e) => edit(i, { qty: Number(e.target.value) || 0 })} /></label>
              <label className="field"><span>{t('bossar.editor.from')}</span><input maxLength={200} value={p.dropped_by ?? ''} onChange={(e) => edit(i, { dropped_by: e.target.value || null })} /></label>
              <div className="boss-edit__flags">
                <label className="check"><input type="checkbox" checked={p.is_unique} onChange={(e) => edit(i, { is_unique: e.target.checked })} /> {t('bossar.editor.unique')}</label>
                <label className="check"><input type="checkbox" checked={p.tradeable} onChange={(e) => edit(i, { tradeable: e.target.checked })} /> {t('bossar.editor.tradeable')}</label>
                <label className="check"><input type="checkbox" checked={p.completes} onChange={(e) => edit(i, { completes: e.target.checked })} /> {t('bossar.editor.completes')}</label>
              </div>
            </div>
            <button type="button" className="icon-btn" aria-label={t('bossar.editor.removePart', { name: p.name })} onClick={() => setList(list.filter((_, j) => j !== i))}><Icon name="stang" size={16} /></button>
          </div>
        ))}
        {parts.length > 0 && <p className="note">{t('bossar.editor.removeHint')}</p>}
      </form>

      <div className="field">
        <span>{t('bossar.editor.addPart')}</span>
        <WikiSearch key={list.length} onPick={addFromWiki} busy={busy} />
      </div>
      <button type="button" className="btn btn--small" onClick={() => setList([...list, blankPart])}>{t('bossar.editor.addManual')}</button>

      {error && <div className="alert" role="alert">{error}</div>}
      <div className="actions">
        <button form={`boss-${boss?.id ?? 'ny'}`} className="btn btn--primary" disabled={busy}>{t('common.save')}</button>
        <button type="button" className="btn btn--ghost" onClick={onCancel}>{t('common.cancel')}</button>
        {boss && <button type="button" className="btn btn--danger" onClick={remove}>{t('common.delete')}</button>}
      </div>
    </div>
  )
}

const blankAlly: Omit<Ally, 'id'> & { id?: string } = { name: '', class: null, player: null }

/** Guildmedlemmar utan konto: lägg till flera i rad, klicka på ett namn för att ändra eller ta bort. */
export function AllyEditor({ onSaved, onClose }: {
  /** id = nyss tillagd, null = ändrad eller borttagen */
  onSaved: (id: string | null) => Promise<void>
  onClose: () => void
}) {
  const { t } = useI18n()
  const [list, setList] = useState<Ally[]>([])
  const [a, setA] = useState(blankAlly)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const r = await loadAllies()
    setList(r.allies)
    if (r.error) setError(r.error)
  }, [])
  useEffect(() => { load() }, [load])

  async function after(id: string | null) {
    setA(blankAlly)
    await Promise.all([load(), onSaved(id)])
  }

  async function submit() {
    setBusy(true)
    setError(null)
    const r = await saveAlly(a)
    if (r.error) setError(r.taken ? t('bossar.guild.taken', { name: a.name.trim() }) : r.error)
    else await after(a.id ? null : r.id)
    setBusy(false)
  }

  async function remove() {
    if (!a.id || !confirm(t('bossar.guild.deleteConfirm', { name: a.name }))) return
    const err = await deleteAlly(a.id)
    setError(err)
    if (!err) await after(null)
  }

  return (
    <div className="boss-form">
      <h2 className="panel-title">{t('bossar.guild')}</h2>
      <p className="note">{t('bossar.guild.intro')}</p>
      {list.length > 0 && (
        <div className="chips boss-allies">
          {list.map((x) => (
            <button key={x.id} type="button" className={`chip${a.id === x.id ? ' is-active' : ''}`} aria-pressed={a.id === x.id}
              onClick={() => setA(a.id === x.id ? blankAlly : x)}>{x.name}</button>
          ))}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="form">
          <label className="field"><span>{t('bossar.guild.name')}</span><input required maxLength={40} value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} /></label>
          <label className="field"><span>{t('bossar.guild.class')}</span>
            <select value={a.class ?? ''} onChange={(e) => setA({ ...a, class: e.target.value || null })}>
              <option value="">{t('bossar.guild.noClass')}</option>
              {Object.entries(CLASSES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <label className="field"><span>{t('bossar.guild.player')}</span><input maxLength={40} value={a.player ?? ''} onChange={(e) => setA({ ...a, player: e.target.value || null })} placeholder={t('bossar.guild.playerHint')} /></label>
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="actions">
          <button className="btn btn--primary" disabled={busy}>{a.id ? t('common.save') : t('bossar.guild.add')}</button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('bossar.guild.close')}</button>
          {a.id && <button type="button" className="btn btn--danger" onClick={remove}>{t('common.delete')}</button>}
        </div>
      </form>
    </div>
  )
}
