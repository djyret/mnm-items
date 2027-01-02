import { useEffect, useRef, useState } from 'react'
import { fitsSlot } from '../lib/armory'
import { useI18n } from '../lib/i18n'
import { WIKI_HOME, searchWiki, wikiIdFromUrl, type WikiHit } from '../lib/wiki'
import { ItemIcon } from './ItemTooltip'

/** Källhänvisningen wikins villkor kräver där deras data visas. */
export function WikiCredit() {
  const { t } = useI18n()
  return (
    <small className="wiki-credit">
      {t('wiki.credit')} <a href={WIKI_HOME} target="_blank" rel="noreferrer">Monsters and Memories Wiki</a>
    </small>
  )
}

/**
 * Sökruta mot wikin med förslag medan man skriver (från två bokstäver, kort fördröjning så att
 * wikins gräns på 120 anrop/minut inte nås). Med slot visas bara items som passar där.
 */
export function WikiSearch({ onPick, initial = '', busy = false, slot, focusKey = 0, many }: {
  onPick: (hit: WikiHit) => void
  initial?: string
  busy?: boolean
  /** Slotplats (t.ex. FINGER_1): filtrera förslagen */
  slot?: string
  /** Höjs när sökrutan ska få fokus (Byt ut … i Armorys meny) */
  focusKey?: number
  /**
   * Flera items i rad: rutan töms efter varje val, och det skrivna kan läggas till även om wikin
   * saknar det. onText får det som står i rutan, så att ett formulär kan ta med det när man sparar.
   */
  many?: { onText: (text: string) => void }
}) {
  const { t } = useI18n()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!focusKey) return
    input.current?.focus({ preventScroll: true })
    input.current?.scrollIntoView({ block: 'center' })
  }, [focusKey])
  const [q, setQ] = useState(initial)
  const [hits, setHits] = useState<WikiHit[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setHits(null)
      return
    }
    let stale = false
    const timer = setTimeout(async () => {
      setSearching(true)
      setError(null)
      try {
        const found = await searchWiki(term)
        if (!stale) setHits(found)
      } catch (err) {
        if (!stale) setError((err as Error).message)
      }
      if (!stale) setSearching(false)
    }, 350)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [q])

  function put(text: string) {
    setQ(text)
    many?.onText(text)
  }

  function pick(h: WikiHit) {
    onPick(h)
    if (!many) return
    put('')
    input.current?.focus({ preventScroll: true })
  }

  const typed = q.trim()
  const shown = hits?.filter((h) => !slot || fitsSlot({ slots: h.slot }, slot)) ?? null

  return (
    <div className="wiki-search">
      <input
        ref={input}
        className="wiki-search__input"
        value={q}
        onChange={(e) => {
          // En inklistrad wikilänk hämtar itemet direkt i stället för att söka
          const id = wikiIdFromUrl(e.target.value)
          if (id) {
            put('')
            onPick({ id, name: id, url: e.target.value.trim(), icon: null, slot: [] })
          } else {
            put(e.target.value)
          }
        }}
        onKeyDown={(e) => {
          // Inuti ett formulär skulle Enter annars spara hela formuläret
          if (many && e.key === 'Enter') e.preventDefault()
        }}
        placeholder={t('wiki.searchPlaceholder')}
        aria-label={t('wiki.searchPlaceholder')}
      />
      {searching && <small>{t('wiki.searching')}</small>}
      {error && <div className="alert">{error}</div>}
      {shown && shown.length === 0 && !searching && <small>{slot && hits!.length > 0 ? t('wiki.noneForSlot') : t('wiki.noHits')}</small>}
      {shown && shown.length > 0 && (
        <ul className="armory__list wiki-search__hits">
          {shown.map((h) => (
            <li key={h.id}>
              <ItemIcon src={h.icon} slot={h.slot[0]} size="sm" />
              <a href={h.url} target="_blank" rel="noreferrer">{h.name}</a>
              {h.slot.length > 0 && <small>{h.slot.join(' ')}</small>}
              <button type="button" className="btn btn--small" disabled={busy} onClick={() => pick(h)}>{t(many ? 'wiki.add' : 'wiki.use')}</button>
            </li>
          ))}
        </ul>
      )}
      {many && typed.length > 1 && shown && !searching && !shown.some((h) => h.name.toLowerCase() === typed.toLowerCase()) && (
        <button type="button" className="btn btn--ghost btn--small" onClick={() => pick({ id: '', name: typed, url: '', icon: null, slot: [] })}>
          {t('wiki.addAnyway', { name: typed })}
        </button>
      )}
      <WikiCredit />
    </div>
  )
}
