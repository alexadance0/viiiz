import { chromium } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import {
  birthState, closeRanks, countryLife, examples, keyRate, musicFormats, musicStream,
  quarterlyInflation, rain, usInflation, weaponCounts, weather, yearlyKills,
} from './settings-demo-data.mjs'

// Run with the Vite server on port 5175 and FFmpeg available on PATH (or set FFMPEG).
const output = new URL('../public/settings-demos/', import.meta.url)
const width = 640, height = 408, header = 47
const fps = 20, hold = 38, fade = 8
const palette = ['#1677a6', '#bd4b12', '#298366', '#6e58a5']

const direct = { showDirectLabels: true, showLegend: false }
const named = (data, yFields) => ({ xField: data.xField, yField: yFields[0], yFields })
const labels = { showValues: true, valueLabelPosition: 'top' }
const grid = { gridColor: '#9b9caa', gridWidth: 1.5, showHorizontalGrid: true }
const panel = (kind, title, config = {}) => ({ kind, config: { title, ...config } })
const {
  populationOrder, windAndSolar, lifeTrend, forestComparison, urbanComparison, generationContrast,
  mobileComparison, grainYield, renewableRank, electricityAccess, sanitationPanels, pollutionPanels,
  doctorPanels, internetPanels, mortalityPanels, fertilityPanels, carbonPanels, migrationPanels, povertyAlign,
  electricityHeatmap, energyStream, incomePrefix, internetSuffix, forestScope, carbonLink,
  penguinFlippers, wineAlcohol, irisPetals, fuelEconomy, diamondCarat, geyserDuration,
} = examples

const yearAxis = { dateAxisStepUnit: 'year', dateLabelFormat: 'year-full', xAxisStep: 10, xAxisLabelRotate: 0 }
const linePanels = (example) => example.yFields.map((field, index) => {
  const max = Math.max(...example.table.rows.map((row) => row[field] ?? 0))
  const magnitude = 10 ** Math.floor(Math.log10(max / 4))
  const step = [1, 2, 2.5, 5, 10].map((multiple) => multiple * magnitude).find((value) => value >= max / 4)
  return panel('line', field, {
    ...named(example, [field]), ...yearAxis, palette: [palette[index]], missingMode: 'connect',
    yAxisMin: 0, yAxisMax: Math.ceil(max / step) * step, yAxisStep: step,
  })
})
const sharedScales = { sharedXScale: true, sharedValueScale: true }
const migrationCharts = migrationPanels.yFields.map((field, index) => panel('horizontal-bar', field, {
  ...named(migrationPanels, [field]), palette: [palette[index]],
}))
const spacingPanels = [
  panel('horizontal-bar', '2018–2025', { numberGrouping: false }),
  panel('horizontal-bar', '2023–2025', { xAxisMin: '2023', numberGrouping: false }),
]
const waffleCountries = populationOrder.table.rows.filter(({ Страна }) => ['Канада', 'Вьетнам', 'Мексика'].includes(Страна))
const waffleColumns = ['Категория', ...waffleCountries.map(({ Страна }) => Страна)]
const wafflePopulation = {
  name: 'Население стран, 1 квадрат = 1 млн',
  source: populationOrder.source, xField: 'Категория', yFields: waffleColumns.slice(1),
  table: { name: 'Население, 2023', columns: waffleColumns, rows: [{
    Категория: 'Население', ...Object.fromEntries(waffleCountries.map(({ Страна, 'Млн человек': value }) => [Страна, value])),
  }] },
}
const wafflePanels = wafflePopulation.yFields.map((country, index) => panel('waffle', country, {
  ...named(wafflePopulation, [country]), waffleCellValue: 1, waffleGap: 3, showValues: false,
  color: palette[index], palette: [palette[index]],
}))
const legendPanels = [
  panel('line', '2000–2010', { ...yearAxis, xAxisStep: 5, showLegend: true, xAxisMin: '2000-01-01', xAxisMax: '2010-01-01', yAxisMin: 0, yAxisMax: 100 }),
  panel('line', '2014–2024', { ...yearAxis, xAxisStep: 5, showLegend: true, xAxisMin: '2014-01-01', xAxisMax: '2024-01-01', yAxisMin: 0, yAxisMax: 100 }),
]
const distribution = { distributionOrientation: 'vertical', distributionShowPoints: false, distributionDensityFillOpacity: .32 }
const violin = { ...distribution, distributionGroupField: 'Группа', distributionBandwidth: .14, showLegend: true }

const demos = [
  ['category-order', 'horizontal-bar', populationOrder, [
    ['Снизу вверх', { categoryAxisInverse: false }], ['Сверху вниз', { categoryAxisInverse: true }],
  ]],
  ['legend-mode', 'line', windAndSolar, [
    ['Без легенды', { ...yearAxis, xAxisStep: 5 }],
    ['Обычная', { ...yearAxis, xAxisStep: 5, showLegend: true }],
    ['Прямые подписи', { ...yearAxis, xAxisStep: 5, ...direct }],
  ]],
  ['legend-standard', 'stacked-bar', weaponCounts, [['Без легенды', {}], ['Обычная легенда', { showLegend: true }]]],
  ['label-gap', 'line', lifeTrend, [
    ['Отступ 4 px', { ...direct, directLabelGap: 4 }],
    ['Отступ 48 px', { ...direct, directLabelGap: 48 }],
  ]],
  ['bar-label-gap', 'horizontal-bar', forestComparison, [
    ['Отступ 4 px', { ...direct, directLabelGap: 4 }],
    ['Отступ 48 px', { ...direct, directLabelGap: 48 }],
  ]],
  ['label-leaders', 'horizontal-bar', urbanComparison, [
    ['Без выносок', { ...direct, directLabelGap: 30 }],
    ['С выносками', { ...direct, directLabelGap: 30, showDirectLabelLines: true }],
  ]],
  ['label-fit', 'bar', rain, [
    ['Все подписи снаружи', { ...labels }],
    ['Внутри, если хватает места', { ...labels, barValueLabelAbsorption: true }],
  ]],
  ['label-contrast', 'normalized-stacked-bar', generationContrast, [
    ['Заданный цвет текста', { ...labels, palette: ['#204c7a', '#d9ebf4', '#713656'], valueLabelPosition: 'inside-center', valueLabelAutoContrast: false }],
    ['Автоматический контраст', { ...labels, palette: ['#204c7a', '#d9ebf4', '#713656'], valueLabelPosition: 'inside-center', valueLabelAutoContrast: true }],
  ]],
  ['label-overlap', 'bar', closeRanks, [
    ['Все подписи', { ...labels, barSeriesGap: -85 }],
    ['Пересечения скрыты', { ...labels, barSeriesGap: -85, valueLabelHideOverlap: true }],
  ]],
  ['bar-width', 'bar', weather, [['Ширина группы 30%', { barWidth: 30 }], ['Ширина группы 85%', { barWidth: 85 }]]],
  ['bar-gap', 'bar', mobileComparison, [
    ['Расстояние −30%', { barSeriesGap: -30 }], ['Расстояние 0%', { barSeriesGap: 0 }], ['Расстояние 80%', { barSeriesGap: 80 }],
  ]],
  ['bar-radius', 'bar', grainYield, [['Радиус 0 px', { barBorderRadius: 0 }], ['Радиус 14 px', { barBorderRadius: 14 }]]],
  ['bar-sort', 'horizontal-bar', renewableRank, [
    ['Как в данных', { barCategorySort: 'none' }],
    ['По значению: от большего', { barCategorySort: 'value-desc' }],
    ['По значению: от меньшего', { barCategorySort: 'value-asc' }],
    ['По названию: А → Я', { barCategorySort: 'name-asc' }],
    ['По названию: Я → А', { barCategorySort: 'name-desc' }],
  ]],
  ['bar-sort-basis', 'stacked-bar', musicFormats, [
    ['Сумма всех рядов', { barCategorySort: 'value-desc', barCategorySortSeries: '' }],
    ['Только 2005 год', { barCategorySort: 'value-desc', barCategorySortSeries: '2005' }],
    ['Только 2016 год', { barCategorySort: 'value-desc', barCategorySortSeries: '2016' }],
  ]],
  ['log-scale', 'scatter', { name: 'Вычисления для обучения ИИ · петаFLOP', source: 'Epoch AI · Our World in Data', ai: true }, [
    ['Линейная шкала', { yAxisScaleType: 'linear' }], ['Логарифмическая шкала', { yAxisScaleType: 'log' }],
  ]],
  ['grid-labels', 'line', electricityAccess, [
    ['Подписи сбоку от сетки', { ...grid, valueAxisLabelPlacement: 'outside' }],
    ['Подписи над линиями сетки', { ...grid, valueAxisLabelPlacement: 'above-grid' }],
  ]],
  ['zero-line', 'bar', quarterlyInflation, [
    ['Обычная сетка', { ...grid, showZeroLine: false }],
    ['Выделена линия 0%', { ...grid, showZeroLine: true, zeroLineColor: '#202027', zeroLineWidth: 2 }],
  ]],
  ['long-labels', 'horizontal-bar', countryLife, [
    ['Не переносить', { xAxisLabelRotate: 0, xAxisLabelOverflow: 'auto' }],
    ['Переносить', { xAxisLabelRotate: 0, xAxisLabelOverflow: 'wrap' }],
    ['Сокращать', { xAxisLabelRotate: 0, xAxisLabelOverflow: 'truncate' }],
  ]],
  ['multiples-gap', 'multiples', sanitationPanels, [
    ['Интервал 12 px', { gap: 12 }], ['Интервал 48 px', { gap: 48 }],
  ], linePanels(sanitationPanels)],
  ['multiples-proportions', 'multiples', pollutionPanels, [
    ['Колонки одинаковой ширины', {}], ['Левая колонка шире', { columnWeights: [1.65, 1] }],
  ], linePanels(pollutionPanels)],
  ['multiples-margins', 'multiples', doctorPanels, [
    ['Без полей отдельных графиков', {}], ['С полями отдельных графиков', { usePanelMargins: true }],
  ], linePanels(doctorPanels)],
  ['multiples-align', 'multiples', povertyAlign, [
    ['Свободное положение', { usePanelMargins: true }],
    ['Области построения выровнены', { usePanelMargins: true, alignPlots: true }],
  ], [panel('horizontal-bar', 'Столбцы', { canvasMarginTop: 20 }), panel('horizontal-lollipop', 'Те же значения', { canvasMarginTop: 72 })]],
  ['multiples-spacing', 'multiples', yearlyKills, [
    ['Ряды одной высоты', { columns: 1, rows: 2 }], ['Одинаковая толщина полос', { columns: 1, rows: 2, equalCategorySpacing: true }],
  ], spacingPanels],
  ['multiples-waffles', 'multiples', wafflePopulation, [
    ['Размер по каждой диаграмме', { columns: 3, rows: 1, columnWeights: [1, 1.12, .85] }],
    ['Одинаковый размер квадратов', { columns: 3, rows: 1, columnWeights: [1, 1.12, .85], equalCategorySpacing: true }],
  ], wafflePanels],
  ['multiples-legend', 'multiples', internetPanels, [
    ['Своя легенда у каждого', {}], ['Одна легенда над сеткой', { sharedLegend: true }],
  ], legendPanels],
  ['multiples-value-scale', 'multiples', mortalityPanels, [
    ['У каждого свой диапазон Y', {}], ['Одна шкала Y для всех', { sharedValueScale: true }],
  ], linePanels(mortalityPanels)],
  ['multiples-x-scale', 'multiples', fertilityPanels, [
    ['У каждого свой диапазон X', {}], ['Один период для всех', { sharedXScale: true }],
  ], [
    panel('line', 'Южная Корея', { ...named(fertilityPanels, ['Южная Корея']), ...yearAxis, xAxisMin: '1970-01-01', xAxisMax: '1999-01-01' }),
    panel('line', 'Мексика', { ...named(fertilityPanels, ['Мексика']), ...yearAxis, xAxisMin: '2000-01-01', xAxisMax: '2023-01-01' }),
  ]],
  ['multiples-scale-labels', 'multiples', carbonPanels, [
    ['У каждого графика', { ...sharedScales, sharedScaleLabels: 'all' }],
    ['Вертикальные — только слева', { ...sharedScales, sharedScaleLabels: 'left' }],
    ['Горизонтальные — только снизу', { ...sharedScales, sharedScaleLabels: 'bottom' }],
    ['Только слева и снизу', { ...sharedScales, sharedScaleLabels: 'outer' }],
  ], linePanels(carbonPanels)],
  ['multiples-category-labels', 'multiples', migrationPanels, [
    ['Категории у каждого графика', {}], ['Общие категории слева', { sharedCategoryLabels: true }],
  ], migrationCharts],
  ['canvas-theme', 'step-line', keyRate, [
    ['Светлая тема', { canvasTheme: 'light', yAxisMin: 0, missingMode: 'connect' }],
    ['Тёмная тема', { canvasTheme: 'dark', yAxisMin: 0, missingMode: 'connect' }],
  ]],
  ['violin-shape', 'violinplot', penguinFlippers, [
    ['Полная', { ...violin, distributionViolinMode: 'full' }],
    ['Половина', { ...violin, distributionViolinMode: 'half' }],
    ['Две группы по половинам', { ...violin, distributionViolinMode: 'split' }],
  ]],
  ['violin-summary', 'violinplot', wineAlcohol, [
    ['Внутренний бокс', { ...violin, distributionViolinSummaryMode: 'box' }],
    ['Линии Q1, медианы и Q3', { ...violin, distributionViolinSummaryMode: 'lines' }],
  ]],
  ['violin-whiskers', 'violinplot', diamondCarat, [
    ['Без усов', { ...violin, distributionViolinShowWhiskers: false }],
    ['Усы до 1,5 IQR', { ...violin, distributionViolinShowWhiskers: true }],
  ]],
  ['violin-side', 'violinplot', irisPetals, [
    ['Половина слева', { ...violin, distributionViolinMode: 'half', distributionViolinHalfSide: 'first' }],
    ['Половина справа', { ...violin, distributionViolinMode: 'half', distributionViolinHalfSide: 'second' }],
  ]],
  ['density-smoothing', 'kde-plot', fuelEconomy, [
    ['Сглаживание 0,05', { distributionOrientation: 'horizontal', distributionBandwidth: .05 }],
    ['Сглаживание 0,30', { distributionOrientation: 'horizontal', distributionBandwidth: .3 }],
  ]],
  ['histogram-bins', 'histogram', birthState, [
    ['6 интервалов', { distributionBinCount: 6 }], ['16 интервалов', { distributionBinCount: 16 }],
  ]],
  ['raincloud-points', 'raincloud', geyserDuration, [
    ['Поверх boxplot', { ...distribution, distributionOrientation: 'horizontal', distributionShowPoints: true, distributionPointSize: 4, distributionRaincloudPointMode: 'overlay' }],
    ['Отдельной строкой', { ...distribution, distributionOrientation: 'horizontal', distributionShowPoints: true, distributionPointSize: 4, distributionRaincloudPointMode: 'separate' }],
  ]],
  ['stream-baseline', 'stream-graph', energyStream, [
    ['Симметрично относительно центра', { streamBaseline: 'centered', streamOrder: 'data', showLegend: true, showDirectLabels: false }],
    ['Минимум колебаний', { streamBaseline: 'wiggle', streamOrder: 'data', showLegend: true, showDirectLabels: false }],
  ]],
  ['stream-order', 'stream-graph', musicStream, [
    ['Как в данных', { streamBaseline: 'centered', streamOrder: 'data' }],
    ['От центра к краям', { streamBaseline: 'centered', streamOrder: 'inside-out' }],
  ]],
  ['moving-average', 'moving-average-line', usInflation, [
    ['Среднее за 3 наблюдения', { movingAverageWindow: 3, movingAverageRawOpacity: .38, missingMode: 'connect' }],
    ['Среднее за 12 наблюдений', { movingAverageWindow: 12, movingAverageRawOpacity: .38, missingMode: 'connect' }],
  ]],
  ['heatmap-scale', 'heatmap', electricityHeatmap, [
    ['Последовательная шкала', { heatmapScaleMode: 'sequential', heatmapLowColor: '#eef3ff', heatmapHighColor: '#244aa0' }],
    ['Расходящаяся · середина 5 000 кВт·ч', { heatmapScaleMode: 'diverging', heatmapMidpoint: 5000, heatmapScaleMin: 0, heatmapScaleMax: 20000, heatmapLowColor: '#244aa0', heatmapHighColor: '#b74927' }],
  ]],
  ['number-prefix', 'bar', incomePrefix, [
    ['Без префикса', { ...labels, numberDecimals: 0 }],
    ['Префикс «$»', { ...labels, numberDecimals: 0, numberPrefix: '$' }],
  ]],
  ['number-suffix', 'horizontal-bar', internetSuffix, [
    ['Без суффикса', { ...labels, numberDecimals: 0, yAxisMax: 100, valueLabelPosition: 'inside-top' }],
    ['Суффикс «%»', { ...labels, numberDecimals: 0, yAxisMax: 100, valueLabelPosition: 'inside-top', numberSuffix: '%', xAxisNumberSuffix: '%' }],
  ]],
  ['number-affix-scope', 'line', forestScope, [
    ['На всех делениях', { numberSuffix: '%', yAxisAffixScope: 'all' }],
    ['Только на первом', { numberSuffix: '%', yAxisAffixScope: 'first' }],
    ['Только на последнем', { numberSuffix: '%', yAxisAffixScope: 'last' }],
    ['На первом и последнем', { numberSuffix: '%', yAxisAffixScope: 'edges' }],
  ]],
  ['number-affix-link', 'bar', carbonLink, [
    ['Одинаково на шкале и у столбцов', { ...labels, numberSuffix: ' т', valueLabelAffixesLinked: true, numberDecimals: 1 }],
    ['Своя подпись у столбцов', { ...labels, numberSuffix: ' т', valueLabelAffixesLinked: false, valueLabelPrefix: '≈ ', valueLabelSuffix: ' т', numberDecimals: 1 }],
  ]],
]

await mkdir(output, { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  await page.goto('http://127.0.0.1:5175/', { waitUntil: 'networkidle' })
  await page.evaluate(async ({ width, height, header }) => {
    const path = '/src/test-fixtures/settingsDemos.browser.tsx'
    window.demo = await import(path)
    document.body.style.cssText = 'margin:0;background:#fff'
    document.getElementById('root').style.display = 'none'
    const host = document.getElementById('settings-demo-chart')
    host.style.cssText += `;left:0;top:${header}px;right:auto;bottom:auto;width:${width}px;height:${height - header}px`
    await document.fonts.load('700 27px Onest')
    await document.fonts.load('600 25px "Wix Madefor Text"')
    await document.fonts.load('500 19px "Wix Madefor Text"')
  }, { width, height, header })

  const selected = new Set(process.argv.slice(2))
  const unchanged = []
  for (const [id, kind, example, states, panels] of demos) {
    if (selected.size && !selected.has(id)) continue
    const charts = []
    for (const [caption, state] of states) {
      await page.evaluate(({ kind, example, state, panels, width, chartHeight, palette }) => {
        const { renderDemo, renderComposition, aiComputeScatterDemoTable, createAiComputeScatterDemoConfig } = window.demo
        const base = {
          canvasWidth: width, canvasHeight: chartHeight, canvasBackground: '#ffffff',
          canvasMarginTop: 16, canvasMarginRight: 22, canvasMarginBottom: 12, canvasMarginLeft: 22,
          showTitle: true, title: example.name, showSubtitle: false,
          showSource: true, source: `Источник: ${example.source}`, showNote: false,
          titleText: { fontFamily: 'Onest, sans-serif', size: 27, color: '#202027', weight: 700, italic: false, lineHeight: 115, align: 'left' },
          sourceText: { fontFamily: 'Onest, sans-serif', size: 15, color: '#55515e', weight: 400, italic: false, lineHeight: 120, align: 'left' },
          headerPlotGap: 15, headerLegendGap: 9, legendPlotGap: 13, plotFooterGap: 11,
          showXAxisTitle: false, showYAxisTitle: false, showValues: false, showLegend: false,
          showHorizontalGrid: true, showVerticalGrid: false, palette, barSeriesGap: 30,
        }
        if (example.ai) {
          const config = createAiComputeScatterDemoConfig()
          renderDemo(aiComputeScatterDemoTable, kind, {
            ...config, ...base, ...state, scatterPointSize: 5,
            xAxisLabelText: { ...config.xAxisLabelText, size: 16 },
            yAxisLabelText: { ...config.yAxisLabelText, size: 16 },
            showVerticalGrid: true,
          })
          return
        }
        const fields = { xField: example.xField, yField: example.yFields[0], yFields: example.yFields }
        const timeAxis = example.table.rows[0]?.[example.xField] instanceof Date ? {
          dateAxisStepUnit: 'year', dateLabelFormat: 'year-full',
          xAxisStep: example.table.rows.length > 45 ? 10 : example.table.rows.length > 14 && !['moving-average-line', 'step-line'].includes(kind) ? 5 : 1,
          xAxisLabelRotate: 0, missingMode: 'connect',
        } : {}
        if (!panels) {
          renderDemo(example.table, kind, { ...base, ...fields, ...timeAxis, ...state })
          return
        }
        const defaults = createPanelTextStyles()
        renderComposition(example.table, {
          ...base, ...fields, ...defaults,
          canvasWidth: Math.round(width * 1.8), canvasHeight: Math.round(chartHeight * 1.8),
          canvasMarginTop: 18, canvasMarginBottom: 18,
        }, panels, state)

        function createPanelTextStyles() {
          const fontFamily = 'Onest, sans-serif'
          const style = { fontFamily, size: 24, color: '#55515e', weight: 400, italic: false, lineHeight: 120, align: 'left' }
          return {
            titleText: { ...base.titleText, size: 47 },
            sourceText: { ...base.sourceText, size: 26 },
            axisLabelText: style, xAxisLabelText: style, yAxisLabelText: style, legendText: style,
            headerPlotGap: 16, headerLegendGap: 12, legendPlotGap: 13,
          }
        }
      }, { kind, example, state, panels, width, chartHeight: height - header, palette })
      const count = panels?.length ?? 1
      await page.waitForFunction((count) => {
        const host = document.getElementById('settings-demo-chart')
        const error = host.querySelector('.chart-render-error')
        if (error) throw new Error(error.textContent)
        return host.querySelectorAll('.chart-canvas-shell[data-render-status="settled"]').length === count
      }, count, { timeout: 12000 }).catch((error) => { throw new Error(`${id} · ${caption}`, { cause: error }) })
      const chart = page.locator(panels ? '#settings-demo-chart .multiples-paper' : '#settings-demo-chart')
      if (panels) {
        for (const field of ['title', 'source']) {
          const text = chart.locator(`[data-composition-text="${field}"] .canvas-rich-text-display`)
          await text.waitFor({ state: 'visible', timeout: 5000 })
        }
      }
      const screenshot = await chart.screenshot({ type: 'png', animations: 'disabled' })
      charts.push({ caption, chart: screenshot.toString('base64') })
    }

    if (new Set(charts.map(({ chart }) => chart)).size !== states.length) {
      unchanged.push(id)
      continue
    }
    const { stills, transitions, poster } = await page.evaluate(async ({ charts, width, height, header, fade, themeDemo }) => {
      const canvas = Object.assign(document.createElement('canvas'), { width, height })
      const ctx = canvas.getContext('2d')
      const images = await Promise.all(charts.map(async ({ chart }) => {
        const img = new Image()
        img.src = `data:image/png;base64,${chart}`
        await img.decode()
        return img
      }))
      const frames = images.map((image, index) => {
        const layer = Object.assign(document.createElement('canvas'), { width, height })
        const brush = layer.getContext('2d')
        brush.fillStyle = '#fff'
        brush.fillRect(0, 0, width, height)
        brush.drawImage(image, (width - image.width) / 2, header + (height - header - image.height) / 2)
        brush.fillStyle = '#f5f5f5'
        brush.fillRect(0, 0, width, header)
        brush.fillStyle = '#d4d4d4'
        brush.fillRect(0, header - 1, width, 1)
        brush.font = '500 17px "Wix Madefor Text", sans-serif'
        const phase = charts.length === 2 ? (index === 0 ? 'До' : 'После') : `${index + 1} / ${charts.length}`
        const badgeWidth = Math.ceil(brush.measureText(phase).width) + 22
        brush.fillStyle = index === 0 ? '#e5e5e5' : '#202027'
        brush.fillRect(20, 8, badgeWidth, 26)
        brush.fillStyle = index === 0 ? '#202027' : '#fff'
        brush.fillText(phase, 31, 27)
        brush.font = '600 21px "Wix Madefor Text", sans-serif'
        brush.fillStyle = '#202027'
        brush.fillText(charts[index].caption, 32 + badgeWidth, 28, width - 54 - badgeWidth)
        const gap = 5
        const segmentWidth = (width - 40 - gap * (charts.length - 1)) / charts.length
        charts.forEach((_, step) => {
          brush.fillStyle = step === index ? '#202027' : '#dedede'
          brush.fillRect(20 + step * (segmentWidth + gap), header - 3, segmentWidth, 2)
        })
        return layer
      })
      const jpeg = () => canvas.toDataURL('image/jpeg', .92).split(',')[1]
      const stills = frames.map((frame) => { ctx.drawImage(frame, 0, 0); return jpeg() })
      const poster = canvas.toDataURL('image/webp', .92).split(',')[1]
      const transitions = frames.map((frame, index) => Array.from({ length: fade }, (_, step) => {
        const t = (step + 1) / (fade + 1)
        const next = frames[(index + 1) % frames.length]
        if (themeDemo) {
          ctx.drawImage(frame, 0, 0)
          ctx.globalAlpha = t * t * (3 - 2 * t)
          ctx.drawImage(next, 0, 0)
        } else {
          // Fade through paper so marks and labels from two states never overlap.
          ctx.fillStyle = '#fff'
          ctx.fillRect(0, 0, width, height)
          const visible = Math.abs(1 - 2 * t)
          ctx.globalAlpha = visible * visible * (3 - 2 * visible)
          ctx.drawImage(t < .5 ? frame : next, 0, 0)
        }
        ctx.globalAlpha = 1
        const labels = t < .5 ? frame : next
        ctx.drawImage(labels, 0, 0, width, header, 0, 0, width, header)
        return jpeg()
      }))
      return { stills, transitions, poster }
    }, { charts, width, height, header, fade, themeDemo: id === 'canvas-theme' })

    const sequence = stills.flatMap((frame, index) => [
      ...Array(hold).fill(Buffer.from(frame, 'base64')),
      ...transitions[index].map((frame) => Buffer.from(frame, 'base64')),
    ])
    const encoded = spawnSync(process.env.FFMPEG ?? 'ffmpeg', [
      '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0',
      '-c:v', 'libvpx', '-pix_fmt', 'yuv420p', '-crf', '17', '-b:v', '0', new URL(`${id}.webm`, output).pathname,
    ], { input: Buffer.concat(sequence) })
    if (encoded.status !== 0) throw new Error(encoded.error?.message ?? encoded.stderr.toString())
    await writeFile(new URL(`${id}.webp`, output), Buffer.from(poster, 'base64'))
    console.log(`${id}: ${states.length} состояний`)
  }
  if (unchanged.length) throw new Error(`Одинаковые кадры в роликах: ${unchanged.join(', ')}`)
} finally {
  await browser.close()
}
