// Väljaren för enchants: en rad per stat som slotten kan få, en knapp per nivå med värdet utskrivet.
// Används i itemformuläret och i rutan som öppnas från Armorys meny.
import { Fragment, useState } from 'react'
import { slotLabel } from '../lib/armory'
import { statLabel } from '../lib/constants'
import { TIERS, enchantSlots, enchantValue, hasEnchant, isCurrent, makeEnchant, statsFor, useEnchantNames, type Enchant } from '../lib/enchants'
import { useI18n } from '../lib/i18n'
import type { Item } from '../lib/types'
import { Modal } from './Modal'
import { WikiCredit } from './Wiki'

export function EnchantPicker({ slots, value, busy = false, onPick }: {
  /** Slotar som i items.slots, bara sådana som har enchants */
  slots: string[]
  value: Record<string, number>
  busy?: boolean
  onPick: (e: Enchant) => void
}) {
  const { t } = useI18n()
  const names = useEnchantNames()
  const tierName = (tier: string) => tier || t('armory.enchant.plain')
  return (
    <div className="enchants">
      <table className="enchants__table">
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">{t('armory.base.attr')}</span></th>
            {TIERS.map((tier) => <th key={tier} scope="col">{tierName(tier)}</th>)}
          </tr>
        </thead>
        <tbody>
          {slots.map((slot) => (
            <Fragment key={slot}>
              {slots.length > 1 && <tr><th colSpan={TIERS.length + 1} scope="colgroup" className="enchants__slot">{slotLabel(slot)}</th></tr>}
              {statsFor(slot).map((stat) => (
                <tr key={stat}>
                  <th scope="row">{statLabel(stat)}</th>
                  {TIERS.map((tier) => {
                    const on = isCurrent(value, stat, tier)
                    return (
                      <td key={tier}>
                        <button type="button" className={`chip${on ? ' is-active' : ''}`} aria-pressed={on} disabled={busy}
                          aria-label={`${statLabel(stat)} +${enchantValue(stat, tier)}, ${tierName(tier)}`}
                          onClick={() => onPick(makeEnchant(names, slot, stat, tier))}>
                          +{enchantValue(stat, tier)}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
      <WikiCredit />
    </div>
  )
}

/** Rutan från menyn: ett klick på värdet sparar och stänger. */
export function EnchantDialog({ item, onSave, onClose }: {
  item: Item
  onSave: (e: Enchant | null) => Promise<string | null>
  onClose: () => void
}) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(e: Enchant | null) {
    setBusy(true)
    setError(null)
    const err = await onSave(e)
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }

  return (
    <Modal title={t('armory.enchant.title', { name: item.name })} onClose={onClose} lightDismiss>
      {error && <div className="alert" role="alert">{error}</div>}
      <EnchantPicker slots={enchantSlots(item)} value={item.enchant_stats} busy={busy} onPick={save} />
      {hasEnchant(item) && (
        <div className="actions">
          <button type="button" className="btn btn--danger" disabled={busy} onClick={() => save(null)}>{t('armory.enchant.remove')}</button>
        </div>
      )}
    </Modal>
  )
}
