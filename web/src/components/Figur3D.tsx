// Karaktären i 3D i porträttets plats i Armory. Klär sig efter slotarna i dockan.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Rorelse, Scen, Vy } from '../figur/scen'
import { slotLabel } from '../lib/armory'
import { dress, type Looks } from '../lib/figur'
import { useI18n } from '../lib/i18n'
import type { Item } from '../lib/types'

const MOVES: Rorelse[] = ['stå', 'gå', 'dansa', 'slå', 'trolla']
const VIEWS: Vy[] = ['fram', 'rygg', 'ansikte']
/** Spelas en gång; de andra pågår tills man väljer nästa */
const ONCE: Rorelse[] = ['slå', 'trolla']

export function Figur3D({ name, looks, worn, hidden }: {
  name: string
  looks: Looks
  worn: Map<string, Item>
  hidden: boolean
}) {
  const { t } = useI18n()
  const stage = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [scen, setScen] = useState<Scen | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [move, setMove] = useState<Rorelse>('stå')
  const [spin, setSpin] = useState(false)
  const dressed = useMemo(() => dress(looks, worn), [looks, worn])

  useEffect(() => {
    let gone = false
    let made: Scen | null = null
    const fail = (e?: unknown) => {
      if (gone) return
      console.error('3D-figuren kunde inte visas', e ?? 'grafiken tappades')
      made?.dispose()
      made = null
      setScen(null)
      setFailed(true)
    }
    import('../figur/scen')
      // Målningen låser sidan en stund: låt webbläsaren visa laddtexten först
      .then((m) => new Promise<typeof m>((ok) => requestAnimationFrame(() => setTimeout(() => ok(m)))))
      .then((m) => {
        if (gone || !stage.current) return
        made = m.skapaScen(stage.current, { panel: panel.current, onLost: () => fail() })
        setScen(made)
      })
      .catch(fail)
    return () => {
      gone = true
      made?.dispose()
    }
  }, [attempt])

  useEffect(() => scen?.wear(dressed.parts), [scen, dressed])

  function retry() {
    setFailed(false)
    setMove('stå')
    setSpin(false)
    setAttempt((n) => n + 1)
  }

  const slots = (s: string[]) => s.map((x) => slotLabel(x)).join(', ')

  return (
    <div className="figur" hidden={hidden}>
      <div ref={stage} className="figur__stage" role="img" aria-label={t('armory.figur.label', { name })} />
      {!scen && !failed && <p className="figur__status" role="status">{t('armory.figur.loading', { name })}</p>}
      {failed && (
        <div className="figur__status" role="alert">
          <p>{t('armory.figur.error')}</p>
          <button type="button" className="btn btn--small" onClick={retry}>{t('armory.figur.retry')}</button>
        </div>
      )}
      <div ref={panel} className="figur__panel">
        {dressed.standIn.length > 0 && <p>{t('armory.figur.standIn', { slots: slots(dressed.standIn) })}</p>}
        {dressed.hidden.length > 0 && <p>{t('armory.figur.hidden', { slots: slots(dressed.hidden) })}</p>}
        <div role="group" aria-label={t('armory.figur.moves')}>
          {MOVES.map((m) => (
            <button key={m} type="button" className="figur__btn" disabled={!scen}
              aria-pressed={ONCE.includes(m) ? undefined : move === m}
              onClick={() => { scen?.play(m); if (!ONCE.includes(m)) setMove(m) }}>
              {t(`armory.figur.${m}`)}
            </button>
          ))}
        </div>
        <div role="group" aria-label={t('armory.figur.views')}>
          {VIEWS.map((v) => (
            <button key={v} type="button" className="figur__btn" disabled={!scen} onClick={() => scen?.view(v)}>
              {t(`armory.figur.${v}`)}
            </button>
          ))}
          <button type="button" className="figur__btn" disabled={!scen} aria-pressed={spin}
            onClick={() => { scen?.spin(!spin); setSpin(!spin) }}>
            {t('armory.figur.spin')}
          </button>
        </div>
      </div>
    </div>
  )
}
