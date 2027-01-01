// Högerklicksmenyn på items i Armory. Öppnas med högerklick, långtryck (Android) eller menytangenten.
// Allt i menyn finns också som knappar i slotpanelen, för den som inte kan högerklicka.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export type MenuEntry =
  | { heading: string }
  | { label: string; icon?: ReactNode; danger?: boolean; run: () => void }

type Open = { label: string; entries: MenuEntry[]; x: number; y: number; trigger: HTMLElement | null }

/**
 * `bind(namn, rader)` ger händelsen att sprida på elementet, `menu` renderas i komponenten. Raderna
 * räknas ut först när menyn öppnas; en tom lista lämnar webbläsarens egen meny i fred.
 */
export function useItemMenu(onOpen?: () => void) {
  const [open, setOpen] = useState<Open | null>(null)
  const close = useCallback(() => setOpen(null), [])

  const bind = (label: string, entries: () => MenuEntry[]) => ({
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      const list = entries()
      if (list.length === 0) return
      e.preventDefault()
      onOpen?.()
      const el = e.currentTarget
      const r = el.getBoundingClientRect()
      // Menytangenten ger ingen muspekare: lägg menyn vid elementet
      const byKey = e.clientX === 0 && e.clientY === 0
      setOpen({
        label, entries: list,
        x: byKey ? r.left + r.width / 2 : e.clientX,
        y: byKey ? r.top + r.height / 2 : e.clientY,
        trigger: el.matches('button, a') ? el : el.querySelector('a, button'),
      })
    },
  })

  const menu = open ? <Menu key={`${open.x}:${open.y}:${open.label}`} {...open} onClose={close} /> : null
  return { bind, menu }
}

const EDGE = 8

function Menu({ label, entries, x, y, trigger, onClose }: Open & { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    const left = Math.max(EDGE, Math.min(x, window.innerWidth - width - EDGE))
    const top = Math.max(EDGE, Math.min(y, window.innerHeight - height - EDGE))
    // Zoomas som innehållet på breda skärmar (--z); left/top räknas då i zoomade pixlar
    const z = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1
    el.style.left = `${left / z}px`
    el.style.top = `${top / z}px`
    el.style.visibility = 'visible'
    el.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll: true })
  }, [x, y])

  useEffect(() => {
    const outside = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('scroll', outside, { passive: true, capture: true })
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('scroll', outside, { capture: true })
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  const back = () => {
    trigger?.focus({ preventScroll: true })
    onClose()
  }

  function onKeyDown(e: ReactKeyboardEvent) {
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      back()
      return
    }
    const all = [...(ref.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
    const at = all.indexOf(document.activeElement as HTMLElement)
    const to = { ArrowDown: (at + 1) % all.length, ArrowUp: (at - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    all[to]?.focus()
  }

  return createPortal(
    <div ref={ref} className="item-menu" role="menu" aria-label={label} onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()}>
      <div className="item-menu__title" aria-hidden="true">{label}</div>
      {entries.map((e, i) => ('heading' in e
        ? <div key={i} className="item-menu__head" role="presentation">{e.heading}</div>
        : (
          <button key={i} type="button" role="menuitem" tabIndex={-1} className={`item-menu__row${e.danger ? ' item-menu__row--danger' : ''}`}
            onClick={() => { back(); e.run() }}>
            {e.icon && <span className="item-menu__icon" aria-hidden="true">{e.icon}</span>}<span>{e.label}</span>
          </button>
        )))}
    </div>,
    document.body,
  )
}
