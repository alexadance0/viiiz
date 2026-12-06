import { useEffect, useRef, useState } from 'react'
import type { DataTable } from '../core/types'
import { Check, Table2, X } from 'lucide-react'

interface Props {
  fileName: string
  sheets: Array<{ name: string; table: DataTable }>
  source?: string
  currentIndex?: number
  warnOnSwitch?: boolean
  onSelect(index: number): void
  onClose(): void
}

export function ExcelSheetDialog({ fileName, sheets, source = 'Книга Excel', currentIndex, warnOnSwitch, onSelect, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  const [pending, setPending] = useState<number>()
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    closeButton.current?.focus()
    return () => node.close()
  }, [])
  useEffect(() => { if (pending !== undefined) confirmButton.current?.focus() }, [pending])
  const label = source === fileName ? source : `${source} · ${fileName}`
  return <dialog ref={dialog} className="date-dialog sheet-dialog data-settings" aria-labelledby="sheet-dialog-title"
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <header><div><h2 id="sheet-dialog-title">Выберите лист</h2><p>{label} · листов: {sheets.length}</p></div><button ref={closeButton} type="button" onClick={onClose} aria-label="Закрыть"><X size={18} aria-hidden="true"/></button></header>
    <div className="dialog-body sheet-list">{sheets.map(({ name, table }, index) => {
      const current = index === currentIndex
      const empty = !table.rows.length || !table.columns.length
      return <button type="button" key={index} aria-current={current || undefined} aria-pressed={pending !== undefined ? index === pending : undefined} disabled={current || empty}
        onClick={() => warnOnSwitch ? setPending(index) : onSelect(index)}>
        <span><Table2 size={17} aria-hidden="true"/></span>
        <div><strong>{name}</strong><small>{empty ? 'Пустой лист' : `${table.rows.length.toLocaleString('ru-RU')} стр. × ${table.columns.length.toLocaleString('ru-RU')} стлб.`}</small></div>
        {current && <b><Check size={14} aria-hidden="true"/>Текущий</b>}
      </button>
    })}</div>
    {pending !== undefined && <p className="sheet-switch-warning" role="status">Лист «{sheets[pending].name}» заменит текущий. Правки данных, выделение и настройки графика будут сброшены.</p>}
    <footer><button className="button" onClick={onClose}>Отмена</button>{pending !== undefined && <button ref={confirmButton} className="button primary" onClick={() => onSelect(pending)}>Сменить лист</button>}</footer>
  </dialog>
}
