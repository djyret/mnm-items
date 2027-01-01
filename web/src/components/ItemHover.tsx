// Item-rutan som svävar bredvid ett item när musen står över det (dockan, Armorys listor, Hem).
// Samma fönster som vid import, så man ser statsen utan att klicka. Bara för mus och tangentbordsfokus:
// på pekskärm finns ingen hover, där gäller klick som förut. useHoverBox är samma ruta med eget innehåll
// (källorna till en stat i GearStats).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { itemIconUrl } from '../lib/items'
import type { Item } from '../lib/types'
import { ItemTooltip } from './ItemTooltip'

type Hover = { id: string; content: ReactNode; rect: DOMRect }

export const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches

/** Rutan med valfritt innehåll. Den som använder den binder sina egna element med show och hide. */
export function useHoverBox() {
  const [hover, setHover] = useState<Hover | null>(null)
  const hide = useCallback(() => setHover(null), [])

  // Rutan står fast i fönstret: skrollar man, eller trycker Esc, försvinner den
  useEffect(() => {
    if (!hover) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide() }
    window.addEventListener('scroll', hide, { passive: true, capture: true })
    window.addEventListener('resize', hide)
    window.addEventListener('keydown', onKey)
    // Pekskärm: rutan öppnas med ett tryck och stängs med nästa
    if (!canHover()) window.addEventListener('pointerdown', hide)
    return () => {
      window.removeEventListener('scroll', hide, { capture: true })
      window.removeEventListener('resize', hide)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', hide)
    }
  }, [hover, hide])

  // beside: rutan hamnar vid sidan av det elementet i stället, i höjd med el
  const show = (id: string, content: ReactNode, el: HTMLElement, beside?: Element | null) => {
    const row = el.getBoundingClientRect()
    const side = beside?.getBoundingClientRect() ?? row
    setHover({ id, content, rect: new DOMRect(side.x, row.y, side.width, row.height) })
  }
  const tip = hover ? <FloatingBox key={hover.id} anchor={hover.rect}>{hover.content}</FloatingBox> : null
  return { show, hide, tip }
}

/**
 * `bind(item)` ger händelserna att sprida på elementet som pekar på itemet, `tip` renderas någonstans
 * i komponenten (den hamnar i body via portal). Tomt item ger inga händelser.
 */
export function useItemHover() {
  const { show, hide, tip } = useHoverBox()
  const bind = (item: Item | null | undefined) => {
    if (!item) return {}
    const open = (el: HTMLElement) => show(item.id, <ItemTooltip item={item} iconUrl={itemIconUrl(item)} />, el)
    return {
      onMouseEnter: (e: MouseEvent<HTMLElement>) => { if (canHover()) open(e.currentTarget) },
      onMouseLeave: hide,
      onFocus: (e: FocusEvent<HTMLElement>) => {
        if (e.currentTarget.matches(':focus-visible')) open(e.currentTarget)
      },
      onBlur: hide,
    }
  }

  return { bind, tip, hide }
}

const GAP = 10
const EDGE = 8

function FloatingBox({ anchor, children }: { anchor: DOMRect; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  // Till höger om itemet om det får plats, annars till vänster; alltid inom fönstret
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    let left = anchor.right + GAP
    if (left + width > window.innerWidth - EDGE) left = anchor.left - GAP - width
    left = Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE))
    const top = Math.max(EDGE, Math.min(anchor.top, window.innerHeight - height - EDGE))
    // Rutan zoomas som innehållet på breda skärmar (--z); left/top räknas då i zoomade pixlar
    const z = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1
    el.style.left = `${left / z}px`
    el.style.top = `${top / z}px`
    el.style.visibility = 'visible'
  }, [anchor])

  return createPortal(
    <div ref={ref} className="item-hover" aria-hidden="true">
      {children}
    </div>,
    document.body,
  )
}
