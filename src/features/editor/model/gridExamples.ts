import { applyCanvasTheme } from '../../../core/chartTextStyle'
import { chartDataValueKey } from '../../../core/chartData'
import type { ChartConfig, DataTable } from '../../../core/types'
import { createDefaultChartConfig } from '../../../entities/chart/model/defaultChartConfig'
import { legacyBarElementKey } from '../../chart-types/bar/compiler'
import { createGridFromData, planGridFromData, type GridRequest } from './multiplesFromData'
import populationData from './data/gridPopulation.json'
import electricityData from './data/gridElectricity.json'
import designerPayData from './data/gridDesignerPay.json'
import centralParkData from './data/gridCentralParkTemperature.json'
import { gridExampleNames } from './gridExampleNames'

interface GridExample {
  table: DataTable
  createConfig(): ChartConfig
}

function editorialGrid(table: DataTable, request: GridRequest, presentation: Partial<ChartConfig>, panelStyle: (panel: ChartConfig, index: number) => Partial<ChartConfig>) {
  const defaults = createDefaultChartConfig()
  const base: ChartConfig = {
    ...defaults, kind: request.kind, canvasPreset: 'custom',
    canvasMarginLeft: 36, canvasMarginRight: 36, canvasMarginTop: 30, canvasMarginBottom: 28,
    titleText: { ...defaults.titleText, size: 36 },
    subtitleText: { ...defaults.subtitleText, size: 18 },
    noteText: { ...defaults.noteText, size: 14 },
    sourceText: { ...defaults.sourceText, size: 13 },
    legendText: { ...defaults.legendText, size: 15 },
    headerPlotGap: 22, headerLegendGap: 15, legendPlotGap: 16, plotFooterGap: 20, noteSourceGap: 5,
    gridColor: '#e1e2e6', showSubtitle: true, showNote: Boolean(presentation.note),
    ...presentation,
  }
  const themed = base.canvasTheme === 'dark' ? applyCanvasTheme(base, 'dark') : base
  const config = createGridFromData(table, themed, request, planGridFromData(table, request))
  const grid = config.multiples!
  grid.panels = grid.panels.map((panel, index) => panel && ({
    ...panel,
    config: {
      ...panel.config,
      titleText: { ...panel.config.titleText, size: 19, weight: 650 },
      subtitleText: { ...panel.config.subtitleText, size: 14, color: '#545962' },
      headerPlotGap: 10, showXTicks: false, showYTicks: false,
      showXAxisLine: true, showYAxisLine: false, showVerticalGrid: false, showHorizontalGrid: true,
      ...panelStyle(panel.config, index),
    },
  }))
  return { config, grid }
}

// Ipsos Predictions 2025, p. 24. Each percentage is a published survey result.
const economyMeasures = ['Цены обгонят доходы', 'Налоги вырастут', 'Инфляция вырастет', 'Безработица вырастет', 'Ставки вырастут']
const economyTable: DataTable = {
  name: gridExampleNames.economy,
  columns: ['Страна', ...economyMeasures],
  rows: [
    ['FR', 82, 86, 69, 73, 60],
    ['CAN', 81, 77, 67, 67, 50],
    ['DEU', 81, 75, 69, 70, 45],
    ['ITA', 79, 70, 64, 66, 55],
    ['UK', 77, 85, 64, 66, 56],
    ['USA', 68, 61, 59, 52, 54],
    ['JPN', 56, 71, 74, 57, 49],
  ].map(([country, ...values]) => ({ Страна: country, ...Object.fromEntries(economyMeasures.map((name, index) => [name, values[index]])) })),
}
function economyConfig() {
  const { config, grid } = editorialGrid(economyTable, {
    mode: 'measures', kind: 'bar', xField: 'Страна', rowField: '', columnField: '', measures: economyMeasures, columns: 5,
  }, {
    canvasWidth: 1260, canvasHeight: 650,
    title: 'Франция лидирует по четырём из пяти ожиданий в G7',
    subtitle: 'Доля участников опроса, считавших каждое событие вероятным в 2025 году',
    note: 'По росту инфляции выделяется Япония (74%). Опрос проходил с 25 октября по 8 ноября 2024 года.',
    source: 'Источник · Ipsos Global Advisor, Predictions 2025, стр. 24',
    numberSuffix: '%', numberDecimals: 0,
  }, (panel, index) => {
    const accent = '#c53b2e'
    const highlighted = index === 2 ? ['FR', 'JPN'] : ['FR']
    return {
      barWidth: 90, barFillColor: '#d9dadd', valueLabelPosition: 'top', valueLabelAutoContrast: false,
      xAxisLabelRotate: 0, xAxisLabelOverflow: 'auto', xAxisLabelText: { ...panel.xAxisLabelText!, size: 10 },
      elementStyles: Object.fromEntries(highlighted.map((country) => {
        const color = index === 2 && country === 'FR' ? '#ab5855' : accent
        return [legacyBarElementKey(panel.yField, country), { color, showLabel: true, valueText: { ...panel.valueText, color, size: 14, weight: 700 } }]
      })),
    }
  })
  Object.assign(grid, { gap: 20, columnWeights: [1.16, 1, 1, 1, 1], valueMin: 0, valueMax: 100, valueStep: 20 })
  return config
}

// UN WPP 2024 (medium), five-year age groups, as published by PopulationPyramid.net.
const population = populationData as Array<[string, number, Array<[string, number, number]>]>
const sexes = ['Мужчины', 'Женщины']
const populationTable: DataTable = {
  name: gridExampleNames.population,
  columns: ['Страна', 'Год', 'Возраст', ...sexes],
  textColumns: ['Возраст'],
  rows: population.flatMap(([country, year, groups]) => groups.map(([age, male, female]) => ({
    Страна: country, Год: new Date(year, 0, 1), Возраст: age, Мужчины: male, Женщины: female,
  }))),
}
function populationConfig() {
  const { config, grid } = editorialGrid(populationTable, {
    mode: 'matrix', kind: 'butterfly', xField: 'Возраст', rowField: 'Страна', columnField: 'Год', measures: sexes,
  }, {
    canvasWidth: 1080, canvasHeight: 1120,
    title: 'Как меняется возрастная структура населения',
    subtitle: 'Численность населения по возрастным группам, млн человек',
    note: 'Шкала одинакова для трёх лет каждой страны. У США свой диапазон.',
    source: 'Источник · ООН, World Population Prospects 2024, средний сценарий · PopulationPyramid.net',
  }, (panel, index) => {
    const [country, , groups] = population[index]
    const total = groups.reduce((sum, [, male, female]) => sum + male + female, 0)
    const limit = country === 'США' ? 15 : 75
    const ages = groups.map(([age]) => age).reverse()
    return {
      subtitle: `Всего ${total.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн`, showSubtitle: true,
      categoryOrder: ages.map(chartDataValueKey), butterflyCategoryPosition: 'center', barWidth: 94,
      categoryLabelOverrides: { y: Object.fromEntries(ages.map((age, i) => [`${i}:${age}`, i % 4 === 0 ? age : ''])) },
      yAxisMin: -limit, yAxisMax: limit, yAxisStep: limit / 3,
      showHorizontalGrid: false, showVerticalGrid: true, showXAxisLine: false,
      xAxisLabelText: { ...panel.xAxisLabelText!, size: 10 }, yAxisLabelText: { ...panel.yAxisLabelText!, size: 11 },
      seriesStyles: { Мужчины: { color: '#5b649f' }, Женщины: { color: '#ad657e' } },
    }
  })
  Object.assign(grid, { gap: 24, sharedValueScale: false, sharedScaleLabels: 'all' })
  return config
}

// Ember Monthly Electricity Data (CC BY 4.0). Other = total minus the four named fuels.
const electricity = electricityData as Array<[string, Array<[string, number, number, number, number, number]>]>
const fuels = ['Гидро', 'Газ', 'Уголь', 'Атом', 'Прочие']
const electricityTable: DataTable = {
  name: gridExampleNames.electricity,
  columns: ['Страна', 'Месяц', ...fuels],
  rows: electricity.flatMap(([country, months]) => months.map(([month, ...generation]) => ({
    Страна: country, Месяц: new Date(`${month}-01T00:00:00`),
    ...Object.fromEntries(fuels.map((fuel, index) => [fuel, generation[index]])),
  }))),
}
function electricityConfig() {
  const colors = ['#297da2', '#83bdc3', '#585d64', '#d9515d', '#d9d1c7']
  const { config, grid } = editorialGrid(electricityTable, {
    mode: 'groups', kind: 'normalized-stacked-area', xField: 'Месяц', rowField: 'Страна', columnField: '', measures: fuels, columns: 3,
  }, {
    canvasWidth: 1080, canvasHeight: 810, canvasBackground: '#fff8f0',
    title: 'На чём держится электроэнергетика шести стран',
    subtitle: 'Доля источника в месячной выработке · 2016–2023',
    note: '«Прочие» включают все источники вне четырёх названных категорий. Исходные объёмы в таблице — в ТВт·ч.',
    source: 'Источник · Ember, Monthly Electricity Data · CC BY 4.0',
    numberDecimals: 0,
  }, () => ({
    dateLabelFormat: 'year-full', dateAxisStepUnit: 'year', dateAxisAnchor: '2016-01-01', xAxisStep: 2,
    showMarker: false, areaFillOpacity: 1,
    seriesStyles: Object.fromEntries(fuels.map((fuel, index) => [fuel, { color: colors[index], lineWidth: 0 }])),
  }))
  Object.assign(grid, { gap: 26, sharedScaleLabels: 'left' })
  return config
}

const salary = designerPayData as Array<[string, number[]]>
const salaryBins = ['≤20', ...Array.from({ length: 14 }, (_, i) => `${20 * (i + 1)}–${20 * (i + 2)}`), '≥300']
const salaryAxisLabels = new Map([[0, '≤20'], [5, '100'], [10, '200'], [15, '≥300']])
const shareField = 'Доля респондентов, %'
const salaryTable: DataTable = {
  name: gridExampleNames.salary,
  columns: ['Грейд', 'Зарплата, тыс. ₽', shareField],
  textColumns: ['Зарплата, тыс. ₽'],
  rows: salary.flatMap(([grade, shares]) => shares.map((share, index) => ({
    Грейд: grade, 'Зарплата, тыс. ₽': salaryBins[index], [shareField]: share,
  }))),
}
function salaryConfig() {
  const subtitles = ['50% зарабатывают от 20 до 60 тыс. ₽', '47% — в трёх выделенных интервалах', '15% зарабатывают от 300 тыс. ₽', '49% зарабатывают от 300 тыс. ₽']
  const { config, grid } = editorialGrid(salaryTable, {
    mode: 'groups', kind: 'bar', xField: 'Зарплата, тыс. ₽', rowField: 'Грейд', columnField: '', measures: [shareField], columns: 2,
  }, {
    canvasWidth: 1060, canvasHeight: 800, canvasBackground: '#f8f9fb',
    title: 'Как распределяются зарплаты дизайнеров',
    subtitle: 'Зарплата за месяц, тыс. ₽ · доля респондентов внутри каждого грейда',
    note: 'Доли по интервалам приблизительные: восстановлены по высоте столбцов исходной диаграммы.',
    source: 'Источник · исследование Т—Ж «Сколько зарабатывают дизайнеры», 2024',
    numberSuffix: '%',
  }, (panel, index) => {
    const highlighted = index === 0 ? [1, 2] : index === 1 ? [2, 3, 4] : [15]
    return {
      subtitle: subtitles[index], showSubtitle: true,
      barWidth: 100, barFillColor: '#c7d9f4', barBorderWidth: 1, barBorderColor: '#f8f9fb',
      xAxisLabelRotate: 0, xAxisStep: 5, numberDecimals: null, xAxisLabelText: { ...panel.xAxisLabelText!, size: 10 },
      categoryLabelOverrides: { x: Object.fromEntries(salaryBins.map((bin, i) => [`${i}:${bin}`, salaryAxisLabels.get(i) ?? ''])) },
      elementStyles: Object.fromEntries(highlighted.map((bin) => [legacyBarElementKey(shareField, salaryBins[bin]), { color: '#4d83cc' }])),
    }
  })
  Object.assign(grid, { gap: 28, valueMin: 0, valueMax: 50, valueStep: 10 })
  return config
}

// Pew Research Center, Most common online platforms among teens, 2014–15 and 2024.
const socialPlatforms = [
  { name: 'Facebook', color: '#305bc7', early: 71, recent: 32 },
  { name: 'Instagram', color: '#a82872', early: 52, recent: 61 },
  { name: 'Snapchat', color: '#93600e', early: 41, recent: 55 },
]
const socialUseTable: DataTable = {
  name: gridExampleNames.socialUse,
  columns: ['Период', 'Платформа', 'Ответ', 'Доля, %'],
  textColumns: ['Период'],
  rows: ['2014–2015', '2024'].flatMap((period, index) => socialPlatforms.flatMap(({ name, early, recent }) => {
    const share = index === 0 ? early : recent
    return [
      { Период: period, Платформа: name, Ответ: 'Пользуются', 'Доля, %': share },
      { Период: period, Платформа: name, Ответ: 'Остальные', 'Доля, %': 100 - share },
    ]
  })),
}
function socialUseConfig() {
  const { config } = editorialGrid(socialUseTable, {
    mode: 'matrix', kind: 'waffle', rowField: 'Период', columnField: 'Платформа', xField: 'Ответ', measures: ['Доля, %'],
  }, {
    canvasWidth: 1040, canvasHeight: 750, canvasBackground: '#f7f6fb',
    title: 'Facebook уступил Instagram и Snapchat',
    subtitle: 'Доля подростков США 13–17 лет, которые говорят, что пользуются платформой',
    note: 'Один квадрат — 1 процентный пункт. Один участник мог пользоваться несколькими платформами.',
    source: 'Источник · Pew Research Center, опросы 2014–2015 и 2024 годов',
  }, (panel, index) => ({
    waffleRows: 10, waffleColumns: 10, waffleGap: 2.5, waffleRadius: 0, waffleFillDirection: 'top',
    waffleLabelPosition: 'right', waffleLabelColor: 'category', showLegend: false, pieShowNames: false,
    numberDecimals: 0,
    valueText: { ...panel.valueText, size: 31, weight: 700 },
    seriesStyles: { Пользуются: { color: socialPlatforms[index % socialPlatforms.length].color }, Остальные: { color: '#e2dfeb' } },
    elementStyles: { [`pie:${panel.yField}\u001f${chartDataValueKey('Пользуются')}`]: { showLabel: true } },
  }))
  return config
}

// Olympedia, United States, Medals by Games. Counts are awards in the medal table.
const summerGames: Array<[string, number, number, number]> = [
  ['Афины · 2004', 36, 39, 26],
  ['Пекин · 2008', 36, 39, 37],
  ['Лондон · 2012', 48, 26, 32],
  ['Рио · 2016', 46, 37, 38],
  ['Токио · 2020', 39, 41, 33],
  ['Париж · 2024', 40, 44, 42],
]
const medalTypes = ['Золото', 'Серебро', 'Бронза']
const medalTable: DataTable = {
  name: gridExampleNames.medals,
  columns: ['Игры', 'Медаль', 'Количество'],
  rows: summerGames.flatMap(([edition, ...counts]) => medalTypes.map((medal, index) => ({
    Игры: edition, Медаль: medal, Количество: counts[index],
  }))),
}
function medalsConfig() {
  const { config, grid } = editorialGrid(medalTable, {
    mode: 'groups', kind: 'waffle', rowField: 'Игры', columnField: '', xField: 'Медаль', measures: ['Количество'], columns: 6,
  }, {
    canvasWidth: 1440, canvasHeight: 482, canvasBackground: '#fffaf1',
    title: 'От Афин до Парижа. Медали США на летних Олимпиадах',
    subtitle: 'Шесть Олимпиад на одной шкале · один квадрат — одна медаль',
    note: 'Игры «Токио 2020» прошли в 2021 году. Командная награда считается одной медалью.',
    source: 'Источник · Olympedia, медальный зачёт США по Олимпиадам',
  }, (panel, index) => {
    const [, gold, silver, bronze] = summerGames[index]
    return {
      subtitle: `Всего ${gold + silver + bronze}`,
      titleText: { ...panel.titleText, size: 19, weight: 650, align: 'center' },
      subtitleText: { ...panel.subtitleText, size: 14, color: '#545962', align: 'center' },
      showSubtitle: true, waffleColumns: 10, waffleGap: 2.5, waffleRadius: 0,
      waffleCellValue: 1, waffleFillDirection: 'top', pieValueFormat: 'absolute',
      waffleLabelPosition: 'legend', showValues: false,
      seriesStyles: { Золото: { color: '#bf8c21' }, Серебро: { color: '#657f97' }, Бронза: { color: '#a45434' } },
    }
  })
  grid.sharedLegend = true
  grid.sharedLegendMarker = 'square'
  return config
}

// Published chart accompanying the November 2024 survey by «Если быть точным».
const donationGroups = ['Все', 'Мужчины', 'Женщины']
const donationField = 'Направление помощи'
const donationsTable: DataTable = {
  name: gridExampleNames.donations,
  columns: [donationField, ...donationGroups],
  rows: [
    ['Дети, нуждающиеся в лечении', 29.7, 22.7, 35],
    ['Малоимущие', 22.3, 22.2, 22.4],
    ['Бездомные животные и приюты', 20.9, 14.1, 26.2],
    ['Детские дома и дома престарелых', 17.7, 17.7, 17.7],
    ['Российские военные и добровольцы СВО', 17.1, 15.1, 18.7],
    ['Заключённые и бывшие заключённые', 2, 2.1, 2],
    ['Мигранты и беженцы', 1.8, 1.4, 2.2],
    ['Жертвы насилия', 1.6, 0.5, 2.5],
    ['Сексуальные меньшинства', 1.5, 0.8, 1.9],
    ['Другие категории', 0.9, 1.6, 0.4],
  ].map(([category, all, men, women]) => ({ [donationField]: category, Все: all, Мужчины: men, Женщины: women })),
}
function donationsConfig() {
  const { config, grid } = editorialGrid(donationsTable, {
    mode: 'measures', kind: 'horizontal-bar', xField: donationField, rowField: '', columnField: '', measures: donationGroups, columns: 3,
  }, {
    canvasWidth: 1070, canvasHeight: 1040, canvasTheme: 'dark',
    title: 'Чаще всего через фонды жертвовали на лечение детей',
    subtitle: 'Доля респондентов, делавших пожертвования в фонды, по направлениям помощи',
    source: 'Источник · опрос «Если быть точным», ноябрь 2024',
    numberSuffix: '%',
  }, (panel) => ({
    barWidth: 70, barFillColor: '#317774',
    showValues: true, barValueLabelAbsorption: true, barValueLabelAbsorptionPadding: 7, valueLabelAutoContrast: false,
    showXAxisLine: false, showYAxisLine: false, showXAxisLabels: false, showYAxisLabels: false,
    showHorizontalGrid: false, showVerticalGrid: false,
    xAxisLabelText: { ...panel.axisLabelText, size: 19 },
    valueText: { ...panel.valueText, size: 19, weight: 650 },
    elementStyles: Object.fromEntries(donationsTable.rows.slice(5).map((row) => [
      legacyBarElementKey(panel.yField, row[donationField]),
      { color: '#ff9878', valueText: { ...panel.valueText, size: 19, weight: 650, color: '#ff9878' } },
    ])),
  }))
  Object.assign(grid, { gap: 21, sharedCategoryLabels: true, equalCategorySpacing: true, valueMin: 0, valueMax: 36, valueStep: 10 })
  return config
}

// NOAA NCEI Daily Summaries, USW00094728, metric TMAX, 2022–2024.
const temperatureField = 'Максимальная температура'
const centralParkTable: DataTable = {
  name: gridExampleNames.centralPark,
  columns: ['Дата', 'Год', temperatureField],
  textColumns: ['Год'],
  rows: Object.entries(centralParkData).flatMap(([year, temperatures]) =>
    temperatures.map((value, day) => ({ Дата: new Date(Number(year), 0, day + 1), Год: year, [temperatureField]: value })),
  ),
}
function centralParkConfig() {
  const { config, grid } = editorialGrid(centralParkTable, {
    mode: 'groups', kind: 'calendar-heatmap', xField: 'Дата', rowField: 'Год', columnField: '', measures: [temperatureField], columns: 1,
  }, {
    canvasWidth: 1100, canvasHeight: 870, canvasBackground: '#faf8f4',
    title: 'Как меняется температура в Нью-Йорке',
    subtitle: 'Суточный максимум в Центральном парке · 2022–2024',
    note: 'Одна ячейка — один день. Во всех трёх календарях цвет соответствует одной и той же температуре.',
    source: 'Источник · NOAA NCEI, Daily Summaries · станция USW00094728',
  }, (panel) => ({
    heatmapScaleMode: 'diverging', heatmapScaleMin: -10, heatmapScaleMax: 40, heatmapMidpoint: 15,
    heatmapLowColor: '#305a9a', heatmapMidColor: '#f0e9df', heatmapHighColor: '#a82520',
    heatmapShowScale: true, heatmapScalePosition: 'bottom', heatmapCellGap: 2,
    headerPlotGap: 5, showHorizontalGrid: false, showXAxisLine: false,
    xAxisLabelText: { ...panel.axisLabelText, size: 13 },
    yAxisLabelText: { ...panel.axisLabelText, size: 12 },
    numberDecimals: null, numberSuffix: ' °C',
  }))
  grid.gap = 10
  grid.sharedLegend = true
  grid.sharedLegendPosition = 'bottom'
  grid.sharedHeatmapAppearance = { heatmapScaleMin: -10, heatmapScaleMax: 40 }
  return config
}

export const gridExamples: Record<keyof typeof gridExampleNames, GridExample> = {
  economy: { table: economyTable, createConfig: economyConfig },
  population: { table: populationTable, createConfig: populationConfig },
  electricity: { table: electricityTable, createConfig: electricityConfig },
  salary: { table: salaryTable, createConfig: salaryConfig },
  socialUse: { table: socialUseTable, createConfig: socialUseConfig },
  medals: { table: medalTable, createConfig: medalsConfig },
  donations: { table: donationsTable, createConfig: donationsConfig },
  centralPark: { table: centralParkTable, createConfig: centralParkConfig },
}
