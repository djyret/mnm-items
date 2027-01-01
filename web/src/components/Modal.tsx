// En ruta ovanpå sidan (native dialog: fokus stannar i rutan, Esc stänger).
import { useEffect, useRef, type ReactNode } from 'react'
import { useI18n } from '../lib/i18n'
import { Icon } from './Icon'

export function Modal({ title, onClose, lightDismiss = false, wide = false, children }: {
  title: string
  onClose: () => void
  /** Klick utanför stänger. Inte för formulär, där ändringar skulle gå förlorade. */
  lightDismiss?: boolean
  wide?: boolean
  children: ReactNode
}) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => before?.focus({ preventScroll: true })
  }, [])

  return (
    <dialog ref={ref} className={`modal${wide ? ' modal--wide' : ''}`} aria-label={title} onClose={onClose}
      onClick={(e) => { if (lightDismiss && e.target === ref.current) ref.current?.close() }}>
      <div className="panel modal__panel">
        <div className="modal__head">
          <h2 className="panel-title">{title}</h2>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={() => ref.current?.close()}><Icon name="stang" /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
