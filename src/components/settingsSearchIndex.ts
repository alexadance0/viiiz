import type { SettingsSearchEntry } from '../features/editor/model/settingsSearch'

const sectionAliases: [RegExp, string][] = [
  [/Размер и фон/, 'ширина высота разрешение формат холста'],
  [/Легенда|Обозначения рядов|Подписи рядов/i, 'легенда шрифт размер цвет маркер расположение прямые подписи'],
  [/Подписи значений/, 'показать скрыть числа значения шрифт размер цвет формат'],
  [/^Подписи секторов$/, 'доли проценты значения перенос выноски шрифт формат'],
]

function labelText(element: Element | null): string {
  if (!element) return ''
  const copy = element.cloneNode(true) as Element
  copy.querySelectorAll('input,select,textarea,button,svg,small,option,[aria-hidden="true"],.color-control,.hero-date-picker,.setting-hint').forEach((child) => child.remove())
  return copy.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

export function collectSettingsSearchIndex(root: HTMLElement) {
  const entries: SettingsSearchEntry[] = [], targets = new Map<string, HTMLElement>(), counts = new Map<string, number>()
  root.querySelectorAll<HTMLElement>('[data-settings-search-category]').forEach((panel) => {
    const category = panel.dataset.settingsSearchCategory!, categoryLabel = panel.dataset.settingsSearchLabel!
    panel.querySelectorAll<HTMLElement>('summary,label,button,[role="tab"],h4,h5,legend,.palette-custom-heading > strong').forEach((element) => {
      const hidden = element.closest('[aria-hidden="true"]')
      if ((hidden && panel.contains(hidden) && !hidden.matches('[data-settings-search-reveal]')) || element.matches('[tabindex="-1"]:not([role="tab"])') || element.closest('.custom-palette,.text-align-buttons,.setting-hint')) return
      if (element.tagName === 'LABEL' && element.querySelector('label')) return
      if (element.tagName === 'BUTTON' && labelText(element.closest('label'))) return
      const kind = element.getAttribute('role') === 'tab' ? 'tab' : element.matches('summary,h4,h5,legend,.palette-custom-heading > strong') ? 'group' : 'control'
      let title = element.getAttribute('aria-label') ?? labelText(element)
      if (!title || title.length > 140) return
      const path: string[] = []
      for (let parent = element.parentElement; parent && parent !== panel; parent = parent.parentElement) {
        const heading = parent.matches('details') ? parent.querySelector(':scope > summary') : parent.matches('section,fieldset,.settings-group') ? parent.querySelector(':scope > header h3,:scope > header strong,:scope > h3,:scope > h4,:scope > h5,:scope > legend') : null
        const text = labelText(heading)
        if (text && text !== title && !path.includes(text)) path.unshift(text)
      }
      const options = [...element.querySelectorAll('option')].map((option) => option.textContent).join(' ')
      const typography = element.closest('.text-style-editor') ? 'шрифт текст буквы кегль font' : ''
      const axisTab = kind === 'tab' && element.closest('.dual-axis-target-tabs')
      const affixTab = kind === 'tab' && element.closest('.number-affix-tabs')
      // These sections reveal extra fields only after choosing a mode. Keep the
      // section discoverable without changing the chart just to perform a search.
      const aliases = kind === 'group' ? sectionAliases.filter(([pattern]) => pattern.test(title)).map(([, words]) => words).join(' ') : ''
      const lineSeries = element.matches('.series-settings.line-appearance-settings > summary') ? 'ряды данных цвет толщина линии тип форма пропуски стиль линий' : ''
      const keywords = `${aliases} ${options} ${typography} ${lineSeries} ${axisTab ? 'ось шкала диапазон минимум максимум шаг деления формат чисел подписи заголовок цвет шрифт' : ''}`
      if (axisTab && (title === 'Левая' || title === 'Правая')) title += ' шкала'
      const base = JSON.stringify([category, path, title]), occurrence = counts.get(base) ?? 0
      counts.set(base, occurrence + 1)
      const id = `${base}:${occurrence}`
      entries.push({ id, category, categoryLabel, title, path, keywords, kind })
      // Mode tabs can change the chart. Navigate to their section instead;
      // Axis and affix object tabs are navigation without a data change.
      const target = kind === 'tab' && !axisTab && !affixTab ? element.closest('details')?.querySelector<HTMLElement>(':scope > summary') ?? element : element
      targets.set(id, target)
    })
  })
  return { entries, targets }
}
