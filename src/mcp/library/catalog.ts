import type { ChartInput } from '../chart'
import { currencyData } from '../currencyData.fixture'

export const groups = ['Динамика', 'Сравнение', 'Структура', 'Распределение', 'Связи', 'Композиции'] as const
type Group = (typeof groups)[number]
type Chart = Omit<ChartInput, 'title'>
const purple = '#6940C6',
  lilac = '#BBA7ED',
  green = '#007965',
  blue = '#116FAD',
  orange = '#D65B34',
  pale = '#DCE3EA'
const palette = [purple, lilac, '#EF906E', '#5C918D', '#DBB147']
const demo = 'демонстрационные данные'
const cities = ['Север', 'Центр', 'Восток', 'Юг', 'Запад']
const years = ['2019', '2020', '2021', '2022', '2023', '2024', '2025']
const markets = ['Север', 'Запад', 'Центр', 'Восток']
const growth = [
  [26, 11, 8, 4],
  [32, 15, 12, 5],
  [81, 33, 23, 9],
  [48, 21, 15, 7],
  [30, 14, 9, 5],
  [34, 13, 9, 4],
  [44, 15, 12, 6],
]
const currency = {
  xLabel: 'Год',
  yLabels: ['Доллар США', 'Евро', 'Фунт', 'Иена', 'Другие'],
  rows: currencyData.map(([x, ...values]) => ({ x, values })),
  source: 'БМР, расчёты ФРС США',
  ySuffix: '%',
  xStep: 5,
}
const wide = (xLabel: string, xs: string[], yLabels: string[], values: number[][]) => ({
  xLabel,
  yLabels,
  rows: xs.map((x, i) => ({ x, values: values[i] })),
})
const one = (xs: string[], values: number[], yLabel: string, xLabel = 'Категория') => ({
  xLabel,
  yLabel,
  rows: xs.map((x, i) => ({ x, y: values[i] })),
})
const table = (names: string[], rows: (string | number)[][]) => ({
  columns: names.map((name, i) => ({
    name,
    type: typeof rows[0][i] === 'number' ? ('number' as const) : ('text' as const),
  })),
  rows,
})
const sectors = ['Туризм', 'Торговля', 'Банки', 'Связь', 'Страхование', 'Логистика', 'Энергетика', 'Строительство']
const uses = ['Сервис', 'Рекомендации', 'Аналитика', 'Реклама']
const survey = [
  [61, 30, 17, 12],
  [54, 33, 24, 21],
  [48, 26, 32, 14],
  [43, 19, 30, 17],
  [40, 20, 19, 8],
  [35, 14, 24, 9],
  [29, 19, 11, 12],
  [18, 10, 9, 8],
]
const pair = {
  table: table(
    ['Район', '2019', '2025'],
    cities.map((c, i) => [c, [32, 51, 48, 20, 14][i], [76, 68, 54, 49, 32][i]]),
  ),
  roles: { x: 'Район', start: '2019', end: '2025' },
  ySuffix: '%',
}
const districts = Array.from({ length: 32 }, (_, i) => [
  12 + i * 1.1,
  Math.round(68 - i * 1.2 + Math.sin(i * 17) * 8),
  Math.round(54 - i * 0.9 + Math.cos(i * 13) * 11),
])
const samples = Array.from({ length: 220 }, (_, i) =>
  ['2022', '2023', '2024', '2025'].map((year, j) => [
    year,
    Math.round(50 - j * 6 + Math.sin(i * 31) * 9 + Math.sin(i * 5) * 7 + Math.cos(i * 17) * 6),
  ]),
).flat()
const distribution = { table: table(['Сезон', 'Минуты'], samples), roles: { group: 'Сезон', y: ['Минуты'] } }
const focus = {
  seriesStyles: Object.fromEntries(
    markets.map((name, i) => [name, { color: i ? '#8992A2' : purple, lineWidth: i ? 2 : 5, showMarker: false }]),
  ),
}
function entry(id: string, group: Group, title: string, technique: string, avoid: string, chart: Chart) {
  const input: ChartInput = {
    title,
    source: demo,
    colors: palette,
    ...chart,
    settings: { canvasWidth: 1100, canvasHeight: 740, ...chart.settings },
  }
  return { id, group, title, technique, avoid, input }
}
export const examples = [
  entry(
    'peak-context',
    'Динамика',
    'Инвестиции на Севере выросли в 2,5 раза',
    'Один яркий ряд на фоне остальных. Подписи у концов линий освобождают место для пояснения пика.',
    'Если все ряды равноценны, сохраните различимые цвета.',
    {
      kind: 'line',
      ...wide('Год', years, markets, growth),
      ySuffix: ' млн',
      settings: { ...focus, showSubtitle: true, subtitle: 'С 2020 по 2021 год объём инвестиций вырос с 32 до 81 млн', showDirectLabels: true, showLegend: false },
      elements: [{ row: 3, series: 'Север', color: purple, markerSize: 12, showLabel: true }],
    },
  ),
  entry(
    'cohorts',
    'Динамика',
    'Больше всего квартир построили в 2008 году',
    'Цвет объединяет годы в периоды строительства, высота показывает объём за каждый год.',
    'Границы групп должны иметь обоснование.',
    {
      kind: 'bar',
      ...one(
        Array.from({ length: 30 }, (_, i) => String(1995 + i)),
        [
          9, 12, 14, 18, 21, 19, 15, 12, 14, 18, 23, 26, 31, 34, 32, 31, 26, 21, 19, 17, 16, 19, 24, 27, 30, 31,
          29, 25, 24, 22,
        ],
        'Квартиры',
        'Год',
      ),
      ySuffix: ' тыс.',
      elements: Array.from({ length: 30 }, (_, i) => ({
        row: i + 1,
        color: [blue, orange, green][Math.floor(i / 10)],
        showLabel: i === 13,
      })),
      settings: { showSubtitle: true, subtitle: 'Число квартир в год за три десятилетия с 1995 по 2024 год' },
    },
  ),
  entry(
    'currency-peak',
    'Динамика',
    'Доля доллара достигла максимума в 2016 году',
    'Выделите весь ряд и подпишите только его максимум. Сохраните остальные валюты для контекста.',
    'Не интерпретируйте совпадение дат как причину.',
    {
      kind: 'line',
      ...currency,
      emphasis: { mode: 'focus', series: 'Доллар США', accent: blue },
      elements: [{ row: 18, series: 'Доллар США', showLabel: true, showMarker: true, markerSize: 12 }],
      settings: { showSubtitle: true, subtitle: 'Валютная структура международных банковских обязательств' },
    },
  ),
  entry(
    'step-price',
    'Динамика',
    'За два года тариф меняли трижды',
    'Ступени сохраняют уровень между датами изменения тарифа.',
    'Не используйте для непрерывных измерений.',
    {
      kind: 'step-line',
      ...one(
        Array.from({ length: 24 }, (_, i) => new Date(Date.UTC(2023, i, 1)).toISOString().slice(0, 7)),
        Array.from({ length: 24 }, (_, i) => (i < 8 ? 32 : i < 16 ? 38 : i < 20 ? 46 : 49)),
        'Тариф',
        'Дата',
      ),
      colors: [green],
      ySuffix: ' ₽',
      elements: [1, 10, 18, 22].map((row) => ({ row, showLabel: true })),
    },
  ),
  entry(
    'two-paths',
    'Динамика',
    'Доля доллара выросла, а доля евро снизилась',
    'Подпишите линии напрямую и выделите значения на концах.',
    'Слишком близкие подписи лучше вынести в легенду.',
    {
      kind: 'line',
      ...currency,
      yLabels: currency.yLabels.slice(0, 2),
      rows: currency.rows.map((r) => ({ ...r, values: r.values.slice(0, 2) })),
      colors: [blue, orange],
      settings: {
        showSubtitle: true, subtitle: 'Доли в международных банковских обязательствах с 1999 по 2024 год',
        showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'both', showValueLabelMarkers: true,
      },
    },
  ),
  entry(
    'pulse',
    'Динамика',
    'На выходных парк заполняется посетителями',
    'Сохраните недельный ритм и отметьте необычный всплеск.',
    'Для длинной истории покажите агрегированные периоды.',
    {
      kind: 'line',
      ...one(
        Array.from({ length: 84 }, (_, i) => new Date(Date.UTC(2025, 0, 6 + i)).toISOString().slice(0, 10)),
        Array.from({ length: 84 }, (_, i) =>
          i === 47 ? 880 : Math.round([230, 260, 280, 268, 370, 580, 510][i % 7] + 40 * Math.sin(i)),
        ),
        'Посетители',
        'Дата',
      ),
      colors: [green],
      settings: { yAxisMax: 1200, yAxisStep: 200 },
      callouts: [{
        type: 'text', x: 33, y: 19, widthPercent: 19, text: '22 февраля, в субботу,\nв парке 880 человек',
        highlights: [{text: '880 человек', color: orange, bold: true}],
        side: 'right', at: .25, controls: { first: {x: 40, y: 0}, second: {x: 0, y: -46} },
        endGap: 11, to: { row: 48 },
      }],
      elements: [{ row: 48, showLabel: false, markerSize: 13, color: orange }],
    },
  ),
  entry(
    'rank-focus',
    'Сравнение',
    'Банки замыкают тройку лидеров',
    'Сортировка по значению и один контрастный столбец для выбранной категории.',
    'Не сортируйте хронологию по величине.',
    {
      kind: 'horizontal-bar',
      ...one(
        sectors,
        survey.map((r) => r[0]),
        'Используют ИИ в сервисе',
      ),
      colors: [pale],
      elements: [{ row: 3, color: purple }],
      ySuffix: '%',
      settings: { showSubtitle: true, subtitle: 'Доля компаний, применяющих ИИ в обслуживании клиентов', showVerticalGrid: false, showYAxisLabels: false },
    },
  ),
  entry(
    'top-three',
    'Сравнение',
    'Больше всего заказов в декабре, июне и августе',
    'Выделите только три лучших месяца, сохранив календарный порядок.',
    'При равенстве на границе проверьте состав лидеров.',
    {
      kind: 'bar',
      ...one(
        'Янв Фев Мар Апр Май Июн Июл Авг Сен Окт Ноя Дек'.split(' '),
        [24, 31, 45, 36, 52, 84, 66, 79, 61, 38, 71, 91],
        'Заказы',
      ),
      emphasis: { mode: 'top', count: 3, accent: green },
      ySuffix: ' тыс.',
    },
  ),
  entry(
    'balance',
    'Сравнение',
    'В четырёх филиалах расходы превысили доходы',
    'Разделите значения цветом по знаку и проведите линию нуля.',
    'Цветовые интервалы требуют содержательной границы.',
    {
      kind: 'bar',
      ...one(['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И'], [-54, -32, -18, -9, 4, 16, 24, 45, 59], 'Баланс'),
      emphasis: { mode: 'bins', thresholds: [0], colors: [orange, blue] },
      ySuffix: ' млн ₽',
      settings: { showZeroLine: true, showLegend: false, showSubtitle: true, subtitle: 'Доходы за вычетом расходов по каждому филиалу' },
    },
  ),
  entry(
    'paired',
    'Сравнение',
    'Доля велопоездок выросла во всех районах',
    'Соедините наблюдения за два года, чтобы показать расстояние между ними.',
    'Обе точки пары должны относиться к одному объекту.',
    { kind: 'dumbbell', ...pair, colors: ['#9274CF', purple], settings: { showValues: true } },
  ),
  entry(
    'mirror',
    'Сравнение',
    'Чем занимаются дети и родители вместе',
    'Зеркальные столбцы помогают сравнить ответы двух групп в одинаковом порядке.',
    'Для небольших разрывов лучше использовать пары точек.',
    {
      kind: 'butterfly',
      table: table(
        ['Занятие', 'Отцы', 'Матери'],
        [
          ['Кино', 70, 80],
          ['Игры', 66, 58],
          ['Прогулки', 58, 74],
          ['Спорт', 48, 22],
          ['Чтение', 32, 50],
          ['Поездки', 27, 28],
        ],
      ),
      roles: { x: 'Занятие', left: ['Отцы'], right: ['Матери'] },
      colors: [purple, '#DE5282'],
      settings: { showValues: true },
      ySuffix: '%',
    },
  ),
  entry(
    'slope',
    'Сравнение',
    'Карты обошли наличные по доле платежей',
    'Наклон показывает направление изменений между двумя датами.',
    'Для промежуточных колебаний нужна временная линия.',
    {
      kind: 'slope',
      ...wide(
        'Год',
        ['2018', '2025'],
        ['Наличные', 'Карты', 'Телефон'],
        [
          [62, 35, 3],
          [16, 52, 32],
        ],
      ),
      colors: [orange, blue, green],
      ySuffix: '%',
    },
  ),
  entry(
    'survey',
    'Структура',
    'Как часто покупатели используют поиск',
    'Упорядоченная шкала ответов с приглушённой серединой и двумя цветовыми полюсами.',
    'Нормализация допустима для непересекающихся ответов.',
    {
      kind: 'horizontal-normalized-stacked-bar',
      ...wide(
        'Сервис',
        ['Маркетплейсы', 'Поисковики', 'Магазины', 'Соцсети', 'Ассистенты'],
        ['Никогда', 'Редко', 'Иногда', 'Часто', 'Всегда'],
        [
          [4, 7, 18, 32, 39],
          [8, 12, 23, 31, 26],
          [14, 20, 31, 21, 14],
          [21, 20, 28, 21, 10],
          [34, 18, 29, 12, 7],
        ],
      ),
      colors: [orange, '#FAB59B', '#E5E5E9', lilac, purple],
      settings: { showValues: true, showVerticalGrid: false, showYAxisLabels: false },
    },
  ),
  entry(
    'waffle',
    'Структура',
    'Только 12 из 100 городов имеют трамвай',
    'Одна клетка соответствует городу. Большое нейтральное поле передаёт масштаб.',
    'Не выдавайте округлённые доли за точное число объектов.',
    { kind: 'waffle', ...one(['Есть трамвай', 'Нет трамвая'], [12, 88], 'Города'), colors: [green, '#E6E7E2'] },
  ),
  entry(
    'treemap',
    'Структура',
    'На жильё уходит почти половина бюджета',
    'Сопоставьте площади статей расходов и выделите крупнейшую.',
    'Для близких значений используйте столбцы.',
    {
      kind: 'treemap',
      ...one(['Жильё', 'Еда', 'Транспорт', 'Досуг', 'Одежда', 'Связь'], [47, 23, 12, 9, 6, 3], 'Расходы'),
      ySuffix: '%',
      settings: { showValues: true, treemapLabelPosition: 'top-left', treemapLeafText: { size: 19, weight: 600, fontFamily: 'Onest, sans-serif', color: '#2b2b2b', italic: false, lineHeight: 120, align: 'left' } },
      colors: [purple, '#8077AB', '#A69BCD', '#C6B9E4', '#ADA7B8', '#D3CEDB'],
    },
  ),
  entry(
    'flow',
    'Структура',
    'По 490 из 1 000 заявок отправили приглашения',
    'Ширина потока передаёт число заявок на каждой развилке.',
    'Проверьте баланс входящих и исходящих потоков.',
    {
      kind: 'sankey',
      table: table(
        ['Этап', 'Итог', 'Заявки'],
        [
          ['Заявки', 'Отбор', 720],
          ['Заявки', 'Отказ', 280],
          ['Отбор', 'Приглашение', 490],
          ['Отбор', 'Резерв', 230],
        ],
      ),
      roles: { x: 'Этап', target: 'Итог', y: ['Заявки'] },
      colors: [blue, green, '#BBC6D1', purple, lilac],
    },
  ),
  entry(
    'ridge',
    'Распределение',
    'С каждым сезоном время забега сокращается',
    'Сравните форму распределений на единой шкале времени.',
    'Нужны индивидуальные результаты, одних средних недостаточно.',
    {
      kind: 'ridgeline',
      ...distribution,
      settings: { showSubtitle: true, subtitle: 'Время финиша в минутах. Линия отмечает медиану.', distributionBandwidth: .055, yAxisMin: 0, yAxisMax: 80 },
      colors: ['#AB235D'],
    },
  ),
  entry(
    'box',
    'Распределение',
    'Как менялось время финиша по сезонам',
    'Сопоставьте медианы и межквартильные интервалы.',
    'Для показа нескольких пиков лучше использовать плотность.',
    {
      kind: 'boxplot',
      ...wide('Забег', Array.from({ length: 220 }, (_, i) => String(i + 1)), ['2022','2023','2024','2025'],
        Array.from({ length: 220 }, (_, i) => samples.slice(i*4,i*4+4).map(r=>Number(r[1])))),
      settings: { showLegend: false, showSubtitle: true, subtitle: 'Время в минутах. Черта внутри каждого прямоугольника показывает медиану' },
      colors: [blue],
    },
  ),
  entry(
    'hist',
    'Распределение',
    'Сколько минут занимает поездка',
    'Частоты по интервалам показывают типичную длительность поездки.',
    'Не используйте для категорий.',
    {
      kind: 'histogram',
      settings: {
        showXAxisTitle: true,
        xAxisTitle: 'Время в пути, мин',
        distributionShowMedian: false,
        showYAxisTitle: true,
        yAxisTitle: 'Число поездок',
      },
      table: table(
        ['Минуты'],
        Array.from({ length: 320 }, (_, i) => [Math.round(8 + 62 * (i / 320) ** 2 + Math.sin(i) * 6)]),
      ),
      roles: { y: ['Минуты'] },
      colors: [green],
    },
  ),
  entry(
    'scatter',
    'Связи',
    'Чем дальше от центра, тем реже ходят автобусы',
    'Одна точка на маршрут. Подпишите обе числовые оси и единицы измерения.',
    'Связь сама по себе не доказывает причинность.',
    {
      kind: 'scatter',
      ...one(
        districts.map((r) => r[0].toFixed(1)),
        districts.map((r) => r[1]),
        'Рейсы',
        'Км',
      ),
      xFormat: 'number',
      colors: [green],
      settings: {
        showXAxisTitle: true,
        xAxisTitle: 'Расстояние, км',
        showYAxisTitle: true,
        yAxisTitle: 'Рейсов в день',
      },
    },
  ),
  entry(
    'matrix',
    'Связи',
    'Как отрасли применяют ИИ',
    'Тепловая карта заменяет перегруженные группы столбцов.',
    'Сравнивайте ячейки в одинаковых единицах.',
    {
      kind: 'heatmap',
      ...wide('Применение', uses, sectors, uses.map((_, i) => survey.map(row => row[i]))),
      ySuffix: '%',
      settings: {
        showValues: true,
        heatmapScaleMode: 'sequential',
        heatmapScaleMin: 0,
        heatmapScaleMax: 70,
        heatmapLowColor: '#F3EFFC',
        heatmapHighColor: purple,
      },
    },
  ),
  entry(
    'markets',
    'Композиции',
    'Пик инвестиций во всех регионах в 2021 году',
    'Разнесите линии по панелям с общей шкалой для сравнения уровней.',
    'Не сравнивайте наклоны при разных масштабах.',
    {
      kind: 'line',
      ...wide('Год', years, markets, growth),
      ySuffix: ' млн',
      composition: {
        columns: 2,
        sharedValueScale: true,
        sharedScaleLabels: 'outer', sharedXScale: true,
        panels: markets.map((title) => ({
          title,
          kind: 'line',
          roles: { x: 'Год', y: [title] },
          elements: [{ row: 3, color: purple, showLabel: true }],
        })),
      },
    },
  ),
  entry(
    'aligned',
    'Композиции',
    'Во всех отраслях ИИ чаще применяют в сервисе',
    'Выровняйте отрасли по строкам и отсортируйте по первому показателю.',
    'Не сортируйте панели независимо.',
    {
      kind: 'horizontal-bar',
      ...wide('Отрасль', sectors, uses, survey),
      ySuffix: '%',
      settings: { canvasWidth: 1750 },
      composition: {
        columns: 4,
        sharedValueScale: true,
        sharedLegend: false,
        sharedCategoryLabels: true,
        panels: uses.map((title, i) => ({
          title,
          kind: 'horizontal-bar',
          roles: { x: 'Отрасль', y: [title] },
          settings: { showValues: true, showVerticalGrid: false, showYAxisLabels: false, barFillColor: i ? lilac : purple },
        })),
      },
    },
  ),
  entry(
    'currency-panels',
    'Композиции',
    'Как менялись доли доллара и евро',
    'Две панели с общей шкалой и подписями последнего года.',
    'При большом разбросе проверьте видимость малых колебаний.',
    {
      kind: 'line',
      ...currency,
      composition: {
        columns: 2,
        sharedValueScale: true,
        panels: currency.yLabels
          .slice(0, 2)
          .map((title, i) => ({
            title,
            kind: 'line',
            roles: { x: 'Год', y: [title] },
            settings: {
              seriesStyles: { [title]: { color: i ? orange : blue } },
              showValues: true, valueLabelMode: 'ends', valueLabelEnds: 'last', showValueLabelMarkers: true,
            },
          })),
      },
    },
  ),
  entry(
    'paired-scatter',
    'Композиции',
    'Частота рейсов в двух городах',
    'Две диаграммы рассеяния с одинаковыми диапазонами осей позволяют сравнить облака точек.',
    'Не меняйте пределы шкал между панелями.',
    {
      kind: 'scatter',
      table: table(['Км', 'Город А', 'Город Б'], districts),
      roles: { x: 'Км', y: ['Город А'] },
      settings: {
        showSubtitle: true,
        subtitle: 'По горизонтали — расстояние от центра в км, по вертикали — рейсы за день',
      },
      composition: {
        columns: 2,
        sharedValueScale: true,
        sharedXScale: true,
        panels: ['Город А', 'Город Б'].map((title) => ({
          title,
          kind: 'scatter',
          roles: { x: 'Км', y: [title] },
        })),
      },
    },
  ),
]
