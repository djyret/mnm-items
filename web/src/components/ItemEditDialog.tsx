// Redigera ett item ovanpå Armory, med samma formulär som på itemsidan.
import { useState } from 'react'
import { useI18n } from '../lib/i18n'
import type { Item, ItemDraft } from '../lib/types'
import { ItemFields, OwnershipFields } from './ItemForm'
import { Modal } from './Modal'

export function ItemEditDialog({ item, ownership = false, onSave, onClose }: {
  item: Item
  /** Visa ägare, status och pris (gängets items; gästernas saknar det) */
  ownership?: boolean
  onSave: (draft: ItemDraft) => Promise<string | null>
  onClose: () => void
}) {
  const { t } = useI18n()
  const [draft, setDraft] = useState<ItemDraft>({ ...item })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (!draft.name.trim()) return setError(t('forradet.new.needsName'))
    setBusy(true)
    setError(null)
    const err = await onSave({ ...draft, name: draft.name.trim() })
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }

  return (
    <Modal title={t('armory.edit.title', { name: item.name })} onClose={onClose} wide>
      <ItemFields draft={draft} onChange={setDraft} />
      {ownership && <OwnershipFields draft={draft} onChange={setDraft} />}
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="actions modal__foot">
        <button type="button" className="btn btn--primary" disabled={busy} onClick={save}>{t('common.save')}</button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Modal>
  )
}
