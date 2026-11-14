import type { ChartConfig, ChartTextStyle } from './types'
import { annotationTextHtml, clearInlineStyle, clearInlineFontFamily, clearInlineTextColor } from './annotationHtml'
import { contrastRatio, contrastText, visibleFillColor } from './color'

const textKeys = ['titleText', 'subtitleText', 'axisTitleText', 'axisLabelText', 'legendText', 'valueText', 'noteText', 'sourceText'] as const

/** Apply a text change without flattening each chart's type sizes and emphasis. */
export function applyChartTextStyle(config: ChartConfig, values: Partial<ChartTextStyle>): ChartConfig {
  const style = (current: ChartTextStyle) => ({ ...current, ...values })
  const html = (current: string | undefined) => {
    const next = values.fontFamily ? clearInlineFontFamily(current) : current
    return values.color ? clearInlineTextColor(next) : next
  }
  const next: ChartConfig = {
    ...config,
    ...Object.fromEntries(textKeys.map((key) => [key, style(config[key])])),
    xAxisTitleText: style(config.xAxisTitleText ?? config.axisTitleText), yAxisTitleText: style(config.yAxisTitleText ?? config.axisTitleText),
    xAxisLabelText: style(config.xAxisLabelText ?? config.axisLabelText), yAxisLabelText: style(config.yAxisLabelText ?? config.axisLabelText),
    waffleUnitLegendText: style(config.waffleUnitLegendText ?? config.legendText),
    ...(config.waffleDescriptionText ? { waffleDescriptionText: style(config.waffleDescriptionText) } : {}),
    directLabelText: style(config.directLabelText ?? config.legendText),
    treemapGroupText: style(config.treemapGroupText ?? config.valueText), treemapLeafText: style(config.treemapLeafText ?? config.valueText),
    titleHtml: html(config.titleHtml), subtitleHtml: html(config.subtitleHtml), noteHtml: html(config.noteHtml), sourceHtml: html(config.sourceHtml),
    elementStyles: Object.fromEntries(Object.entries(config.elementStyles).map(([key, current]) => [key, { ...current, ...(current.valueText ? { valueText: style(current.valueText) } : {}) }])),
    seriesStyles: Object.fromEntries(Object.entries(config.seriesStyles).map(([key, current]) => [key, { ...current, ...(current.directLabelText ? { directLabelText: style(current.directLabelText) } : {}) }])),
    annotations: config.annotations.map((annotation) => ({ ...annotation, ...(values.fontFamily ? { fontFamily: values.fontFamily } : {}), html: html(annotation.html) ?? '', fragments: annotation.fragments.map((fragment) => ({ ...fragment, ...(values.color ? { color: values.color } : {}) })) })),
  }
  if (config.dualAxis) next.dualAxis = { ...config.dualAxis, ...Object.fromEntries((['left', 'right'] as const).map((side) => { const group = config.dualAxis![side], axis = group.axis; return [side, { ...group, ...(axis ? { axis: { ...axis, ...(axis.yAxisTitleText ? { yAxisTitleText: style(axis.yAxisTitleText) } : {}), ...(axis.yAxisLabelText ? { yAxisLabelText: style(axis.yAxisLabelText) } : {}) } } : {}) }] })) }
  if (config.multiples) next.multiples = { ...config.multiples, panels: config.multiples.panels.map((panel) => panel ? { ...panel, config: applyChartTextStyle(panel.config, values) } : null) }
  return next
}

export const canvasThemeColors = {
  light: { background: '#ffffff', text: '#2b2b2b', muted: '#666666', axis: '#555555', grid: '#dddddd' },
  dark: { background: '#151922', text: '#f4f4f5', muted: '#b7bbc5', axis: '#727985', grid: '#39414f' },
} as const

const decorationColors = {
  light: { area: '#1923e3', line: '#4f4b59' },
  dark: { area: '#7684ff', line: canvasThemeColors.dark.text },
} as const

export function defaultDecorationColor(type: NonNullable<ChartConfig['decorations']>[number]['type'], background = '#ffffff') {
  const theme = contrastText(background, 4.5) === '#ffffff' ? 'dark' : 'light'
  return decorationColors[theme][type === 'area' ? 'area' : 'line']
}

function themeHighlights(html: string | undefined, background: string, baseColor?: string) {
  if (!html?.includes('background-color')) return html
  const template = document.createElement('template')
  template.innerHTML = html
  for (const element of template.content.querySelectorAll<HTMLElement>('[style]')) {
    if (element.style.backgroundColor && element.style.backgroundColor !== 'transparent') {
      element.style.color = contrastText(element.style.backgroundColor, 4.5, 1, background)
    }
  }
  if (baseColor) for (const node of [...template.content.childNodes]) {
    if (node instanceof HTMLElement) node.style.color ||= baseColor
    else if (node.nodeType === Node.TEXT_NODE && node.textContent) {
      const span = document.createElement('span')
      span.style.color = baseColor
      node.replaceWith(span)
      span.append(node)
    }
  }
  return template.innerHTML
}

/** Apply theme surfaces after the shared text update, including every multiples panel. */
export function applyCanvasTheme(config: ChartConfig, theme: NonNullable<ChartConfig['canvasTheme']>): ChartConfig {
  const colors = canvasThemeColors[theme]
  const surfaces = (current: ChartConfig): ChartConfig => ({
    ...current,
    canvasTheme: theme,
    canvasBackground: colors.background,
    axisLineColor: colors.axis,
    gridColor: colors.grid,
    noteText: { ...current.noteText, color: colors.muted },
    sourceText: { ...current.sourceText, color: colors.muted },
    titleHtml: themeHighlights(current.titleHtml, colors.background),
    subtitleHtml: themeHighlights(current.subtitleHtml, colors.background),
    noteHtml: themeHighlights(current.noteHtml, colors.background),
    sourceHtml: themeHighlights(current.sourceHtml, colors.background),
    canvasTextOverrides: current.canvasTextOverrides && Object.fromEntries(Object.entries(current.canvasTextOverrides).map(([key, override]) => [
      key, override.style?.color && (contrastRatio(override.style.color, colors.background) ?? 4.5) < 4.5
        ? { ...override, style: { ...override.style, color: colors.text } }
        : override,
    ])),
    annotations: current.annotations.map((annotation) => {
      const hasBackground = Boolean(annotation.backgroundColor && annotation.backgroundColor !== 'transparent')
      const background = hasBackground ? visibleFillColor(annotation.backgroundColor, 1, colors.background) : colors.background
      const baseColor = hasBackground ? contrastText(background, 4.5) : colors.text
      return {
        ...annotation,
        textStrokeColor: background,
        html: themeHighlights(annotation.html, background, baseColor),
        fragments: annotation.fragments.map((fragment) => ({
          ...fragment,
          color: fragment.backgroundColor && fragment.backgroundColor !== 'transparent'
            ? contrastText(fragment.backgroundColor, 4.5, 1, background)
            : baseColor,
        })),
      }
    }),
    decorations: current.decorations?.map((item) => {
      const key = item.type === 'area' ? 'area' : 'line'
      const usesDefault = item.color === decorationColors.light[key] || item.color === decorationColors.dark[key]
        || key === 'line' && item.startAnchor?.annotationId && item.color === canvasThemeColors.light.text
      return usesDefault ? { ...item, color: decorationColors[theme][key] } : item
    }),
    ...(current.multiples ? { multiples: { ...current.multiples, panels: current.multiples.panels.map((panel) => panel ? { ...panel, config: surfaces(panel.config) } : null) } } : {}),
  })
  return surfaces(applyChartTextStyle(config, { color: colors.text }))
}

/** One update path for block typography in the canvas toolbar and settings panel. */
export function updateChartTextStyle(config: ChartConfig, key: 'titleText' | 'subtitleText' | 'noteText' | 'sourceText' | 'axisTitleText' | 'axisLabelText' | 'legendText' | 'valueText' | 'xAxisTitleText' | 'yAxisTitleText' | 'xAxisLabelText' | 'yAxisLabelText', values: Partial<ChartTextStyle>): ChartConfig {
  const current = config[key] ?? (key.includes('Title') ? config.axisTitleText : config.axisLabelText)
  const updated = { ...current, ...values }
  const next = { ...config, [key]: updated }
  const field = ({ titleText: 'title', subtitleText: 'subtitle', noteText: 'note', sourceText: 'source' } as const)[key as 'titleText' | 'subtitleText' | 'noteText' | 'sourceText']
  if (!field) return next
  const htmlKey = `${field}Html` as const
  let html: string | undefined = config[htmlKey] ?? annotationTextHtml(config[field])
  const properties = { fontFamily: 'font-family', size: 'font-size', color: 'color', weight: 'font-weight', italic: 'font-style', underline: 'text-decoration', backgroundColor: 'background-color' } as const
  for (const [property, css] of Object.entries(properties)) {
    const name = property as keyof typeof properties
    if (values[name] !== undefined && values[name] !== current[name]) html = clearInlineStyle(html, css)
  }
  if (values.underline !== undefined && values.underline !== current.underline || values.backgroundColor !== undefined && values.backgroundColor !== current.backgroundColor) {
    const wrapper = document.createElement('span')
    wrapper.innerHTML = html ?? annotationTextHtml(config[field])
    const style = updated
    if (style.underline) wrapper.style.textDecoration = 'underline'
    if (style.backgroundColor) wrapper.style.backgroundColor = style.backgroundColor
    html = wrapper.outerHTML
  }
  return { ...next, [htmlKey]: html }
}

export function updateChartTextContent(config: ChartConfig, field: 'title' | 'subtitle' | 'note' | 'source', text: string, html?: string): ChartConfig {
  const style = config[`${field}Text`]
  if (html === undefined && (style.underline || style.backgroundColor)) {
    const root = document.createElement('template')
    root.innerHTML = html ?? annotationTextHtml(text)
    let wrapper = root.content.childNodes.length === 1 && root.content.firstChild instanceof HTMLSpanElement ? root.content.firstChild : null
    if (!wrapper) { wrapper = document.createElement('span'); wrapper.append(root.content); root.content.append(wrapper) }
    if (style.underline) wrapper.style.textDecoration = 'underline'
    if (style.backgroundColor) wrapper.style.backgroundColor = style.backgroundColor
    html = root.innerHTML
  }
  return { ...config, [field]: text, [`${field}Html`]: html }
}
