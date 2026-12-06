import { useEffect, useRef, useState } from 'react'
import { ClipboardPaste, FileUp, Sheet, X } from 'lucide-react'
import type { ColumnType, DataTable } from '../core/types'
import { importFile, importPastedTable, importExcelSheets, importGoogleSheets } from '../core/importers'
import { inferTypes } from '../core/dataProfile'
import { normalizeInWorker } from '../core/workerClient'
import { SettingsCheckbox } from './SettingsCheckbox'
import './AddDataSourcesDialog.css'

type Candidate = { id: string; table: DataTable; selected: boolean }
export function AddDataSourcesDialog({ availableSheets = [], existingNames, onAdd, onClose }: { availableSheets?: DataTable[]; existingNames: string[]; onAdd(sources: Array<{ table: DataTable; types: Record<string, ColumnType> }>): void; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const controller = useRef<AbortController | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>(() => availableSheets.filter((table) => !existingNames.includes(table.name)).map((table) => ({ id: crypto.randomUUID(), table, selected: false })))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [url, setUrl] = useState('')
  const [pastedTable, setPastedTable] = useState('')
  const [progress, setProgress] = useState('')
  useEffect(() => { const node = dialog.current!; node.showModal(); return () => { controller.current?.abort(); node.close() } }, [])
  const append = (tables: DataTable[]) => setCandidates((current) => [...current, ...tables.map((table) => ({ id: crypto.randomUUID(), table, selected: Boolean(table.rows.length && table.columns.length && !existingNames.includes(table.name)) }))])
  const load = async (task: () => Promise<DataTable[]>) => {
    setBusy(true); setError(''); setProgress('Читаем источники…')
    try { append(await task()) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Не удалось прочитать источник') }
    finally { setBusy(false); setProgress('') }
  }
  const add = async () => {
    setBusy(true); setError('')
    const abort = new AbortController(); controller.current = abort
    try {
      const selected = candidates.filter((candidate) => candidate.selected)
      const sources = []
      for (const [index, candidate] of selected.entries()) {
        setProgress(`Подготавливаем ${index + 1} из ${selected.length}: ${candidate.table.name}`)
        const table = await normalizeInWorker(candidate.table, navigator.language || 'ru-RU', (percent) => setProgress(`Подготавливаем ${index + 1} из ${selected.length}: ${percent}%`), abort.signal)
        abort.signal.throwIfAborted()
        if (!table.columns.length || !table.rows.length) throw new Error(`В источнике «${table.name}» нет данных`)
        sources.push({ table, types: inferTypes(table) })
      }
      onAdd(sources)
    } catch (cause) { if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : 'Не удалось подключить источники') }
    finally { setBusy(false); setProgress('') }
  }
  return <dialog ref={dialog} className="date-dialog add-data-sources-dialog data-settings" aria-labelledby="add-sources-title" onCancel={(event) => { event.preventDefault(); onClose() }} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <header><div><h2 id="add-sources-title">Добавить источники</h2><p>Файлы и листы дополняют проект. Текущие данные и оформление сохраняются.</p></div><button type="button" onClick={onClose} aria-label="Закрыть"><X size={18}/></button></header>
    <div className="dialog-body">
      {candidates.length > 0 ? <div className="source-candidates" role="group" aria-label="Источники для подключения">{candidates.map((candidate) => <div className="source-candidate" key={candidate.id}><SettingsCheckbox isDisabled={busy || !candidate.table.rows.length || !candidate.table.columns.length} isSelected={candidate.selected} onChange={(selected) => setCandidates((current) => current.map((item) => item.id === candidate.id ? { ...item, selected } : item))}>{candidate.table.name}</SettingsCheckbox><small>{candidate.table.rows.length.toLocaleString('ru-RU')} строк · {candidate.table.columns.length} столбцов{existingNames.includes(candidate.table.name) ? ' · уже есть в проекте' : ''}</small></div>)}</div> : null}
      <div className="source-grid">
        <label className="source-card upload-card">
          <input aria-label="Файлы дополнительных источников" type="file" accept=".csv,.tsv,.xlsx,.parquet" multiple disabled={busy} onChange={(event) => {
            const files = [...(event.target.files ?? [])]
            event.target.value = ''
            if (files.length) void load(async () => (await Promise.all(files.map(async (file) => file.name.toLowerCase().endsWith('.xlsx') ? (await importExcelSheets(file)).map(({ table }) => table) : file.name.toLowerCase().endsWith('.tsv') ? [{ ...importPastedTable(await file.text()), name: file.name }] : [await importFile(file)]))).flat())
          }}/>
          <span className="source-icon"><FileUp size={22}/></span>
          <strong>Загрузить файлы</strong><p>CSV, TSV, XLSX или Parquet</p>
          <span className="source-card-action">Выбрать с компьютера</span>
        </label>
        <form className="source-card sheet-card" onSubmit={(event) => {
          event.preventDefault()
          if (!busy && url.trim()) void load(async () => (await importGoogleSheets(url.trim())).map(({ table }) => table))
        }}>
          <span className="source-icon sheets"><Sheet size={21}/></span>
          <strong>Google Sheets</strong><p>Вставьте ссылку на таблицу с доступом для просмотра</p>
          <div className="source-sheet-form"><label>Ссылка на таблицу<input type="url" className="text-input" aria-label="Ссылка на Google Sheets" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://docs.google.com/spreadsheets/…" disabled={busy}/></label><button type="submit" className="button primary" disabled={busy || !url.trim()}>Получить листы</button></div>
        </form>
        <form className="source-card source-paste" onSubmit={(event) => {
          event.preventDefault()
          if (!busy && pastedTable.trim()) void load(async () => {
            const table = importPastedTable(pastedTable)
            setPastedTable('')
            return [table]
          })
        }}>
          <label htmlFor="add-source-paste"><span className="source-icon" aria-hidden="true"><ClipboardPaste size={22}/></span>Вставить таблицу</label>
          <textarea id="add-source-paste" className="text-input" rows={2} value={pastedTable} onChange={(event) => setPastedTable(event.target.value)} disabled={busy} placeholder="Ячейки с заголовками из Excel или Google Sheets"/>
          <button type="submit" className="button primary" disabled={busy || !pastedTable.trim()}>Проверить данные</button>
        </form>
      </div>
      {progress && <p role="status">{progress}</p>}
      {error && <p className="source-error" role="alert">{error}</p>}
    </div>
    <footer><button type="button" className="button" onClick={onClose}>Отмена</button><button type="button" className="button primary" disabled={busy || !candidates.some((candidate) => candidate.selected)} onClick={() => void add()}>Добавить выбранные{candidates.some((candidate) => candidate.selected) ? ` · ${candidates.filter((candidate) => candidate.selected).length}` : ''}</button></footer>
  </dialog>
}
