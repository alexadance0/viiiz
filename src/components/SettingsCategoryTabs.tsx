import './SettingsSearch.css'
import { Tabs } from '@heroui/react'
import { ChartNoAxesColumnIncreasing, Frame, LayoutGrid, Search, Shapes, Type, X, createLucideIcon } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { searchSettings, type SettingsSearchEntry } from '../features/editor/model/settingsSearch'
import { collectSettingsSearchIndex } from './settingsSearchIndex'

const AxesAndScales = createLucideIcon('AxesAndScales', [
  ['path', { d: 'M4 3v17h17', key: 'axes' }],
  ['path', { d: 'M8 8h12M8 14h12', strokeDasharray: '2 3', strokeWidth: '1.3', key: 'grid' }],
])

export type SettingsCategory = 'chart' | 'axes' | 'text' | 'canvas' | 'annotations' | 'layout' | 'shared'

interface Props {
  value: SettingsCategory
  chartLabel: string
  showAxes: boolean
  composition?: boolean
  scopeControls?: ReactNode
  children(category: SettingsCategory, searching: boolean): ReactNode
  onNavigate?(): void
  onChange(value: SettingsCategory): void
}

export function SettingsCategoryTabs({ value, chartLabel, showAxes, composition = false, scopeControls, children, onChange, onNavigate }: Props) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState<SettingsSearchEntry[]>([])
  const [pending, setPending] = useState<SettingsSearchEntry | null>(null)
  const [limit, setLimit] = useState(20)
  const inputRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const highlighted = useRef<HTMLElement | null>(null)
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const resultsId = useId()
  const searching = Boolean(query.trim())
  const shellRef = useRef<HTMLElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const items = [
    ...(composition ? [
      { id: 'layout', label: 'Расположение', icon: LayoutGrid, accent: '#202027' },
      { id: 'shared', label: 'Общие шкалы', icon: AxesAndScales, accent: '#4568e1' },
    ] : [
      { id: 'chart', label: chartLabel, icon: ChartNoAxesColumnIncreasing, accent: '#1923e3' },
      ...(showAxes ? [{ id: 'axes', label: 'Оси и шкалы', icon: AxesAndScales, accent: '#4568e1' }] : []),
    ]),
    { id: 'text', label: 'Текст', icon: Type, accent: '#e033ab' },
    { id: 'canvas', label: 'Холст', icon: Frame, accent: '#bd4b12' },
    ...(!composition ? [{ id: 'annotations', label: 'Аннотации и акценты', icon: Shapes, accent: '#36a476' }] : []),
  ] as const
  const active = items.find((item) => item.id === value) ?? items[0]
  const results = useMemo(() => searchSettings(index, query), [index, query])

  useLayoutEffect(() => {
    if (searching && contentRef.current) setIndex(collectSettingsSearchIndex(contentRef.current).entries)
  }, [searching, children])

  useEffect(() => () => {
    clearTimeout(highlightTimer.current)
    highlighted.current?.removeAttribute('data-settings-search-hit')
  }, [])

  useLayoutEffect(() => {
    if (!pending || searching || !contentRef.current) return
    const root = contentRef.current
    const targetForEntry = () => collectSettingsSearchIndex(root).targets.get(pending.id)
    const concealedBy = (target: HTMLElement) => target.closest<HTMLElement>('[data-settings-search-reveal]:is([hidden], [inert])')
    const focusSetting = (target: HTMLElement) => {
      const ancestors: HTMLDetailsElement[] = []
      for (let parent = target.parentElement; parent && parent !== contentRef.current; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) ancestors.unshift(parent)
      }
      ancestors.forEach((details) => { details.open = true })
      if (target.matches('summary') && target.parentElement instanceof HTMLDetailsElement) target.parentElement.open = true
      if (target.getAttribute('role') === 'tab') target.click()
      const control = target.matches('button,input,select,textarea,summary,[role="tab"]') ? target : (target instanceof HTMLLabelElement ? target.control as HTMLElement | null : null) ?? target.querySelector<HTMLElement>('input:not(:disabled),select:not(:disabled),textarea:not(:disabled),button:not(:disabled),[role="textbox"]') ?? target
      if (!control.matches('button,input,select,textarea,summary,[tabindex]')) control.tabIndex = -1
      control.focus({ preventScroll: true })
      clearTimeout(highlightTimer.current)
      highlighted.current?.removeAttribute('data-settings-search-hit')
      highlighted.current = target
      target.dataset.settingsSearchHit = 'true'
      highlightTimer.current = setTimeout(() => target.removeAttribute('data-settings-search-hit'), 2500)
      requestAnimationFrame(() => { if (target.isConnected) target.scrollIntoView({ block: 'center' }) })
    }
    const target = targetForEntry()
    const opener = target && concealedBy(target)?.querySelector<HTMLButtonElement>('[data-settings-search-open]')
    if (opener) {
      opener.click()
      const frame = requestAnimationFrame(() => {
        const revealed = targetForEntry()
        if (revealed && !concealedBy(revealed)) focusSetting(revealed)
        setPending(null)
      })
      return () => cancelAnimationFrame(frame)
    }
    if (target && !concealedBy(target)) focusSetting(target)
    setPending(null)
  }, [pending, searching, children, value])

  const clearSearch = () => { setQuery(''); setLimit(20); inputRef.current?.focus() }
  const navigate = (entry: SettingsSearchEntry) => {
    onNavigate?.()
    onChange(entry.category as SettingsCategory)
    setPending(entry)
    setQuery('')
    setLimit(20)
  }
  const focusResult = (index: number) => resultsRef.current?.querySelectorAll<HTMLButtonElement>('[data-search-result]')[index]?.focus()

  return <section ref={shellRef} className="settings-category-shell" style={{ '--settings-category-accent': active.accent } as CSSProperties}>
    <Tabs className="settings-tabs settings-category-tabs" selectedKey={active.id} onSelectionChange={(key) => {
      const shell = shellRef.current
      const panel = shell?.closest<HTMLElement>('.settings-panel')
      if (shell && panel) {
        const offset = shell.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientTop
        // Reveal the start of the next category without moving the pinned tabs.
        if (offset < 0) panel.scrollTop += offset
      }
      onChange(String(key) as SettingsCategory)
    }}>
    <div className="settings-navigation">
    {scopeControls}
    <div className="settings-search"><Search aria-hidden="true" size={16}/><input ref={inputRef} type="search" value={query} maxLength={120} aria-label="Поиск по настройкам" title="Поиск во всех категориях: например, цвет фона или кегль" aria-controls={searching ? resultsId : undefined} placeholder="Найти настройку" onChange={(event) => { setQuery(event.target.value); setLimit(20) }} onKeyDown={(event) => {
      if (event.key === 'Escape') clearSearch()
      if (searching && results.length && ['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) {
        event.preventDefault()
        if (event.key === 'Enter') navigate(results[0])
        else focusResult(event.key === 'ArrowDown' ? 0 : Math.min(limit, results.length) - 1)
      }
    }}/>{query && <button type="button" aria-label="Очистить поиск" onClick={clearSearch}><X size={15}/></button>}</div>
        <Tabs.ListContainer hidden={searching}><Tabs.List aria-label="Категории настроек">{items.map(({ id, label, icon: Icon }) => <Tabs.Tab id={id} key={id}><Tabs.Indicator/><span className="settings-tab-icon" title={label} aria-hidden="true"><Icon aria-hidden="true"/></span><span className="sr-only">{label}</span></Tabs.Tab>)}</Tabs.List></Tabs.ListContainer>
    </div>
    {searching && <div id={resultsId} ref={resultsRef} className="settings-search-results" onKeyDown={(event) => {
      if (event.key === 'Escape') { event.preventDefault(); clearSearch() }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const buttons = [...(resultsRef.current?.querySelectorAll('[data-search-result]') ?? [])]
        const position = buttons.indexOf(document.activeElement as Element)
        if (position < 0) return
        event.preventDefault()
        const next = position + (event.key === 'ArrowDown' ? 1 : -1)
        if (next < 0) inputRef.current?.focus()
        else focusResult(Math.min(next, buttons.length - 1))
      }
    }}>
      <p className="settings-search-status" role="status">{results.length ? `Найдено настроек: ${results.length}` : 'Подходящих настроек не найдено'}</p>
      {results.length ? <><ul aria-label="Результаты поиска настроек">{results.slice(0, limit).map((entry) => <li key={entry.id}><button type="button" data-search-result onClick={() => navigate(entry)}><span className="settings-search-result-title">{entry.title}</span><span className="settings-search-result-path">{[entry.categoryLabel, ...entry.path].join(' › ')}</span>{entry.related && <span className="settings-search-related">Близкое совпадение</span>}</button></li>)}</ul>{results.length > limit && <button type="button" className="settings-search-more" onClick={() => setLimit(limit + 20)}>Показать ещё · {results.length - limit}</button>}</> : <div className="settings-search-suggestions"><p>Попробуйте другое слово или выберите задачу:</p>{(composition ? ['Расположение', 'Общие шкалы', 'Шрифт', 'Размер холста'] : ['Цвет', 'Шрифт', 'Подписи', 'Размер холста']).map((suggestion) => <button type="button" key={suggestion} onClick={() => { setQuery(suggestion); inputRef.current?.focus() }}>{suggestion}</button>)}</div>}
    </div>}
    <div ref={contentRef} className="settings-browse" hidden={searching} inert={searching}>
      <h3 className="settings-category-title" aria-live="polite">{active.label}</h3>
        {items.map((item) => <Tabs.Panel id={item.id} key={item.id} shouldForceMount={searching}>{searching || item.id === active.id ? <div className="settings-search-content" data-settings-search-category={item.id} data-settings-search-label={item.label}>{children(item.id as SettingsCategory, searching)}</div> : null}</Tabs.Panel>)}
    </div>
    </Tabs>
  </section>
}
