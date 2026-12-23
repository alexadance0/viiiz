# Справочник настроек Виииз для MCP

Сгенерировано командой `npm run build:mcp`. Поля сгруппированы по разделам редактора.

Количество типов графиков в редакторе — 61. Для примера вызовите `list_chart_types` с параметром `kind`. [Формат таблицы и ролей](../MCP.md).

В столбце доступа указано, куда передавать значение. `settings` — в объект настроек, `parameter` — в отдельный аргумент. Поля `editor` относятся к другим режимам редактора, `internal` используются внутри приложения, `deprecated` оставлены для старых проектов.

Полные вложенные схемы, ограничения и примеры доступны через `get_chart_settings` с параметром `keys`. Значения по умолчанию взяты из базового редактора до применения данных и параметров MCP. Прочерк означает отсутствие базового значения.

## Охват

- settings — 375
- parameter — 24
- editor — 12
- internal — 8
- deprecated — 3

## Типы графиков и роли столбцов

В формате `table` передайте привязки через `roles`. Для `y`, `left` и `right` нужны массивы названий. При использовании `series` выберите один показатель Y.

| График | kind | Обязательные роли | Дополнительные роли | Максимум Y |
|---|---|---|---|---|
| Marimekko | marimekko | x, y | series, width | 20 |
| Маримекко с исходными значениями | marimekko-absolute | x, y, width | series | 20 |
| Столбцы | bar | x, y | series | 20 |
| Столбцы с накоплением | stacked-bar | x, y | series | 20 |
| Нормированные столбцы | normalized-stacked-bar | x, y | series | 20 |
| Waterfall | waterfall | x, y | group | 1 |
| Линейчатая | horizontal-bar | x, y | series | 20 |
| Butterfly | butterfly | x, left, right | — | — |
| Линейчатая с накоплением | horizontal-stacked-bar | x, y | series | 20 |
| Нормированная линейчатая | horizontal-normalized-stacked-bar | x, y | series | 20 |
| Леденцовая | lollipop | x, y | series | 20 |
| Леденцовая горизонтальная | horizontal-lollipop | x, y | series | 20 |
| Гантельная | dumbbell | x, start, end | — | — |
| Dot Plot | dot-plot | x, y | series | 20 |
| Arrow Plot | arrow-plot | x, start, end | — | — |
| Линия | line | x, y | series | 20 |
| Сглаженная линия | spline | x, y | series | 20 |
| Ступенчатая линия | step-line | x, y | series | 20 |
| Индекс к дате | indexed-line | x, y | series | 20 |
| Сравнение по годам | seasonal-line | x, y | — | 1 |
| Наклонный график | slope | x, y | series | 20 |
| Динамика рейтинга | bump | x, y | series | 20 |
| Двойные оси | dual-axis | x, left, right | — | — |
| Линия + среднее | moving-average-line | x, y | series | 20 |
| Точки + среднее | moving-average-scatter | x, y | series | 20 |
| Диапазон между линиями | range-line | x, lower, upper | — | — |
| Ступенчатый диапазон | step-range-line | x, lower, upper | — | — |
| Линия с интервалом | confidence-line | x, intervals | — | — |
| Stream Graph | stream-graph | x, y | series | 20 |
| Область | area | x, y | series | 20 |
| Области с накоплением | stacked-area | x, y | series | 20 |
| Нормированные области | normalized-stacked-area | x, y | series | 20 |
| Точечный | scatter | x, y | color, label | 20 |
| Соединённая диаграмма рассеивания | connected-scatter | x, y | color, label, order | 20 |
| Пузырьковая диаграмма | bubble | x, y, size | color, label | 20 |
| Box plot | boxplot | y | group, label, x | 20 |
| Violin plot | violinplot | y | group, label, x | 20 |
| Raincloud plot | raincloud | y | group, label, x | 20 |
| Histogram | histogram | y | group, label, x | 20 |
| KDE plot | kde-plot | y | group, label, x | 20 |
| Ridgeline plot | ridgeline | y | group, label, x | 20 |
| Beeswarm plot | beeswarm | y | group, label, x | 20 |
| Strip plot | strip-plot | y | group, label, x | 20 |
| Jitter plot | jitter-plot | y | group, label, x | 20 |
| Counts plot | counts-plot | y | group, label, x | 20 |
| Barcode plot | barcode-plot | y | group, label, x | 20 |
| Календарная теплокарта | calendar-heatmap | x, y | — | 1 |
| Тепловая карта | heatmap | x, y | — | 20 |
| Круговая | pie | x, y | — | 1 |
| Кольцевая | donut | x, y | — | 1 |
| Вафельная | waffle | x, y | — | 1 |
| Treemap | treemap | x, y | subcategory | 1 |
| Карта России | map-russia | x, y | — | 1 |
| Карта США | map-usa | x, y | — | 1 |
| Карта Европы | map-europe | x, y | — | 1 |
| Карта мира | map-world | x, y | — | 1 |
| Плиточная карта России | tilemap-russia | x, y | — | 1 |
| Плиточная карта США | tilemap-usa | x, y | — | 1 |
| Плиточная карта Европы | tilemap-europe | x, y | — | 1 |
| Плиточная карта мира | tilemap-world | x, y | — | 1 |
| Санкей | sankey | x, y, target | — | 1 |

## line

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| lineInset | Врезка с увеличенным диапазоном дат, from < to в миллисекундах | settings (line, spline, step-line) | object | — |
| lineColorDistribution | Выбор цвета отрезка линии | settings | first, last, direction, change | — |

## data

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| dataSourceIds | Идентификаторы источников данных | editor | массив (string maxLength 1000000) | — |
| seriesMappings | Привязки отдельных рядов | editor | object | — |
| connectIrregularPoints | Соединять точки через пропущенные периоды | settings (line, spline, step-line, indexed-line, dual-axis, area) | boolean | true |
| timeAlignment | Частота выравнивания дат | settings | original, daily, weekly, monthly, quarterly, annual | — |
| sourceMappings | Привязки источников | editor | object | — |
| panelReferenceLines | Сравнительные линии из других панелей | editor | массив (object) | — |
| multiples | Сетка и настройки панелей | editor | object | — |
| categoryOrder | Порядок категорий | settings | массив (string) | — |
| kind | Тип графика | parameter → kind | line, bar, area, spline, dual-axis, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, arrow-plot, bump, step-line, indexed-line, seasonal-line, slope, range-line, step-range-line, confidence-line, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world, moving-average-line, moving-average-scatter, heatmap, calendar-heatmap, treemap, sankey, pie, donut, waffle, marimekko, marimekko-absolute, stacked-area, normalized-stacked-area, stream-graph, scatter, bubble, connected-scatter, boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot | "bar" |
| facetFilters | Фильтры панели | editor | массив (object) | — |
| sharedXPointInset | Общий отступ точек по X | internal | number | — |
| facetSharedX | Общая шкала X у панелей | editor | boolean | — |
| preferredDataSelection | Исходный выбор столбцов | internal | object | {"xField":"month","yFields":["revenue"],"seriesField":""} |
| xField | Столбец X | parameter → xLabel | string maxLength 1000000 | "month" |
| yField | Основной показатель Y | parameter → yLabel | string maxLength 1000000 | "revenue" |
| yFields | Столбцы показателей Y | parameter → yLabels | массив (string maxLength 1000000) | ["revenue"] |
| seriesField | Поле группировки в ряды | parameter → roles.series | string maxLength 1000000 | "" |
| aggregation | Способ агрегации | settings | none, sum, average, min, max, count | "none" |
| valueMode | Абсолютные значения или доли | settings | absolute, percent | "absolute" |
| missingMode | Обработка пропусков | settings | gap, zero, connect | "gap" |
| sourceHtml | Разметка источника | editor | string | — |
| sourceText | Шрифт источника | settings | object | {"fontFamily":"Onest, sans-serif","size":18,"color":"#666666","weight":400,"italic":false,"lineHeight":120,"align":"left"} |
| stepPosition | Положение ступени | settings (step-line, step-range-line) | start, end | "end" |
| indexBaseXValue | Ключ X, например string:2020 для года, number:10 для числа или date:2020-01-01T00:00:00.000Z для даты. По умолчанию первая позиция | settings (indexed-line) | string | — |

## dualAxis

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| dualAxis | Группы рядов и параметры двух осей | settings (dual-axis) | object | — |

## colors

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| colorEncoding | Окрашивание по категориям или числовым диапазонам | settings | object | — |
| paletteName | Название палитры | settings | string maxLength 1000000 | "spectral-11" |
| paletteOriginal | Снимок исходной палитры | internal | object | — |
| palette | Цвета в порядке рядов | settings | массив (string maxLength 1000000) | ["#9e0142","#d53e4f","#f46d43","#fdae61","#fee08b","#ffffbf","#e6f598","#abdda4","#66c2a5","#3288bd","#5e4fa2"] |
| paletteBaseColor | Базовый цвет палитры | settings | string | — |
| paletteReversed | Обратный порядок цветов | settings | boolean | — |
| paletteGradientSteps | Число шагов градиента | settings | number minimum 1 | — |
| paletteMonoSteps | Число монохромных оттенков | settings | integer minimum 1 maximum 9007199254740991 exclusiveMinimum 0 | — |
| paletteGradientColors | Опорные цвета градиента | settings | массив (string maxLength 1000000) / массив (string maxLength 1000000) | ["#3b4cc0","#b40426"] |
| color | Основной цвет графика | settings | string maxLength 1000000 | "#9e0142" |

## canvas

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| minimumPlotInsets | Минимальные отступы области построения | internal | object | — |
| canvasPreset | Пропорции холста | settings | square, portrait, presentation-wide, presentation-standard, custom | "presentation-standard" |
| canvasWidth | Ширина холста, px | settings | number minimum 320 maximum 10000 exclusiveMinimum 0 | 1000 |
| canvasHeight | Высота холста, px | settings | number minimum 320 maximum 10000 exclusiveMinimum 0 | 750 |
| canvasTheme | Тема холста | settings | light, dark | — |
| canvasBackground | Цвет фона холста | settings | string maxLength 1000000 | "#ffffff" |
| autoFitCanvas | Автоматическая подгонка холста | settings | boolean | true |
| canvasMarginTop | Верхнее поле, px | settings | number | 24 |
| canvasMarginRight | Правое поле, px | settings | number | 24 |
| canvasMarginBottom | Нижнее поле, px | settings | number | 24 |
| canvasMarginLeft | Левое поле, px | settings | number | 32 |
| titleSubtitleGap | Отступ между заголовком и подзаголовком | settings | number | 12 |
| headerPlotGap | Отступ от шапки до графика | settings | number | 28 |
| headerLegendGap | Отступ от шапки до легенды | settings | number | 20 |
| legendPlotGap | Отступ от легенды до графика | settings | number | 24 |
| plotFooterGap | Отступ до подвала | settings | number | 24 |
| noteSourceGap | Отступ между примечанием и источником | settings | number | 10 |
| canvasTextOverrides | Изменения текстов на холсте | settings | object | — |

## text

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| customFonts | Встроенные шрифты | editor | массив (object) | — |
| title | Заголовок | parameter → title | string maxLength 1000000 | "Заголовок графика" |
| subtitle | Подзаголовок, включить showSubtitle | settings | string maxLength 1000000 | "Подзаголовок графика" |
| note | Примечание, включить showNote | settings | string maxLength 1000000 | "Комментарий к графику" |
| source | Источник | parameter → source | string maxLength 1000000 | "Источник: данные пользователя" |
| titleHtml | Разметка заголовка | editor | string | — |
| subtitleHtml | Разметка подзаголовка | editor | string | — |
| noteHtml | Разметка примечания | editor | string | — |
| showTitle | Показывать заголовок | settings | boolean | true |
| showSubtitle | Показывать подзаголовок | settings | boolean | true |
| showNote | Показывать примечание | settings | boolean | true |
| showSource | Показывать источник | settings | boolean | true |
| titleText | Шрифт заголовка | settings | object | {"fontFamily":"Onest, sans-serif","size":42,"color":"#2b2b2b","weight":700,"italic":false,"lineHeight":120,"align":"left"} |
| subtitleText | Шрифт подзаголовка | settings | object | {"fontFamily":"Onest, sans-serif","size":25,"color":"#666666","weight":400,"italic":false,"lineHeight":120,"align":"left"} |
| noteText | Шрифт примечания | settings | object | {"fontFamily":"Onest, sans-serif","size":18,"color":"#666666","weight":400,"italic":false,"lineHeight":120,"align":"left"} |

## axes

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| centerXAxisLabels | Центрировать подписи X | settings | boolean | — |
| axisTitleText | Шрифт названий осей | settings | object | {"fontFamily":"Onest, sans-serif","size":20,"color":"#2b2b2b","weight":600,"italic":false,"lineHeight":120,"align":"left"} |
| axisLabelText | Шрифт подписей осей | settings | object | {"fontFamily":"Onest, sans-serif","size":18,"color":"#555555","weight":400,"italic":false,"lineHeight":120,"align":"left"} |
| xAxisTitleText | Шрифт названия X | settings | object | {"fontFamily":"Onest, sans-serif","size":20,"color":"#2b2b2b","weight":600,"italic":false,"lineHeight":120,"align":"left"} |
| yAxisTitleText | Шрифт названия Y | settings | object | {"fontFamily":"Onest, sans-serif","size":20,"color":"#2b2b2b","weight":600,"italic":false,"lineHeight":120,"align":"left"} |
| xAxisLabelText | Шрифт меток X | settings | object | {"fontFamily":"Onest, sans-serif","size":18,"color":"#555555","weight":400,"italic":false,"lineHeight":120,"align":"left"} |
| yAxisLabelText | Шрифт меток Y | settings | object | {"fontFamily":"Onest, sans-serif","size":18,"color":"#555555","weight":400,"italic":false,"lineHeight":120,"align":"left"} |
| xAxisStartLabel | Старая первая метка X | deprecated | string | — |
| xAxisEndLabel | Старая последняя метка X | deprecated | string | — |
| xAxisTitle | Название X | settings | string maxLength 1000000 | "Подпись оси X" |
| yAxisTitle | Название Y | settings | string maxLength 1000000 | "Подпись оси Y" |
| xAxisTitleGap | Отступ названия X | settings | number minimum 0 maximum 120 | 14 |
| yAxisTitleGap | Отступ названия Y | settings | number | 14 |
| xAxisLabelGap | Отступ меток X | settings | number minimum 0 maximum 80 | 8 |
| yAxisLabelGap | Отступ меток Y | settings | number | 8 |
| xAxisPosition | Сторона оси X | settings | top, bottom | "bottom" |
| yAxisPosition | Сторона оси Y | settings | right, left | "left" |
| xAxisMin | Нижняя граница X строкой | settings | string maxLength 1000000 | "" |
| xAxisMax | Верхняя граница X строкой | settings | string maxLength 1000000 | "" |
| xAxisStep | Шаг меток X, для категорий в наблюдениях | settings | null / number minimum 1 | null |
| dateAxisStepUnit | Единица шага дат | settings | auto, day, week, month, quarter, half, year | "auto" |
| dateAxisAnchor | Опорная дата шкалы | settings | string | — |
| yAxisMin | Минимум Y | settings | null / number | null |
| yAxisMax | Максимум Y | settings | null / number | null |
| yAxisStep | Шаг шкалы Y | settings | null / number minimum 0 | null |
| dateLabelFormat | Формат подписей дат | settings | auto, year-full, year-short, year-first-full, half-only, half-only-ru, half-year-en, year-half-en, half-year-ru, year-half-ru, quarter-only, quarter-only-ru, quarter-year, year-quarter, quarter-year-en, year-quarter-en, quarter-context-en, quarter-context-ru, month-year, month-short-year, year-month, month-only-ru, month-full-ru, month-number, month-number-year, month-only-en, month-en-year, year-month-en, year-month-ru, month-context-ru, month-context-en, day-month, day-month-year, date-dmy-slash, date-mdy-slash, date-dmy-en, date-dmy-ru, date-mdy-en, day-context-month-ru, day-context-month-en, iso, week-only, week-only-ru, week-year, week-year-en, year-week-en, year-week-ru, week-context-en, week-context-ru | "auto" |
| showXAxisTitle | Показать название X | settings | boolean | false |
| showYAxisTitle | Показать название Y | settings | boolean | false |
| showXAxisLabels | Показать метки X | settings | boolean | true |
| showYAxisLabels | Показать метки Y | settings | boolean | true |
| showXAxisLine | Линия X | settings | boolean | true |
| showYAxisLine | Линия Y | settings | boolean | false |
| axisLineColor | Цвет осей | settings | string maxLength 1000000 | "#55515e" |
| axisLineWidth | Толщина осей | settings | number minimum 0.5 maximum 8 | 1 |
| axisLineType | Штрих осей | settings | solid, dashed, dotted | "solid" |
| showXTicks | Деления X | settings | boolean | false |
| showYTicks | Деления Y | settings | boolean | false |
| tickLength | Длина делений | settings | number minimum 1 maximum 20 | 6 |
| categoryAxisInverse | Обратный порядок оси категорий | settings | boolean | — |
| axisTitleMode | Режим заголовков осей | settings | standard, editorial | "standard" |
| yAxisScaleType | Масштаб оси Y | settings | linear, log | "linear" |
| xAxisLabelRotate | Угол меток X в градусах | settings | 0 / auto / 30 / 45 / 60 / 90 | "auto" |
| xAxisLabelOverflow | Обработка длинных меток X | settings | auto, wrap, truncate | "auto" |
| categoryAxisLabelAlignment | Выравнивание категорий | settings | outer, plot | "plot" |
| valueAxisLabelPlacement | Расположение меток значений оси | settings | outside, above-grid | — |
| categoryLabelOverrides | Замена подписей категорий по осям | settings | object | {} |

## slope

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| slopeXValues | Два ключа X, например string:2020 и string:2024 для годов. По умолчанию первая и последняя позиции | settings (slope) | массив (string) | — |
| slopeShowValues | Значения наклонного графика | settings (slope) | boolean | true |
| slopeShowStartValue | Начальная подпись | settings (slope) | boolean | — |
| slopeShowEndValue | Конечная подпись | settings (slope) | boolean | — |
| slopeShowSeriesNames | Названия рядов | settings (slope) | boolean | true |
| slopeShowYAxis | Старая видимость Y | deprecated | boolean | — |
| slopeShowChange | Показать изменение | settings (slope) | boolean | false |
| slopeChangeFormat | Формат изменения | settings (slope) | absolute, percent | "absolute" |
| slopeChangePosition | Положение изменения | settings (slope) | start, end, middle | "middle" |
| slopeChangePercentDecimals | Точность процентов | settings (slope) | number minimum 0 maximum 6 | 0 |
| slopeColorByChange | Цвет по знаку изменения | settings (slope) | boolean | false |
| slopeIncreaseColor | Цвет роста | settings (slope) | string maxLength 1000000 | "#168a72" |
| slopeDecreaseColor | Цвет снижения | settings (slope) | string maxLength 1000000 | "#db5a5a" |
| slopeNeutralColor | Цвет без изменений | settings (slope) | string maxLength 1000000 | "#777580" |

## legend

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| legendText | Шрифт легенды | settings | object | {"fontFamily":"Onest, sans-serif","size":19,"color":"#2b2b2b","weight":400,"italic":false,"lineHeight":120,"align":"left"} |
| showLegend | Показывать легенду, по умолчанию в MCP для нескольких рядов | settings | boolean | false |
| legendPosition | Положение легенды | settings | right, top, bottom, left | "top" |
| legendItemOverrides | Текст и видимость элементов легенды | settings | object | — |
| legendMarker | Форма маркера легенды | settings | auto, circle, triangle, diamond, line, square | "auto" |
| legendLabelColorByCategory | Подписи легенды в цвет категорий | settings | boolean | — |

## values

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| valueText | Шрифт значений | settings | object | {"fontFamily":"Onest, sans-serif","size":17,"color":"#2b2b2b","weight":600,"italic":false,"lineHeight":120,"align":"left"} |
| showValues | Показывать значения | settings | boolean | false |
| valueLabelPosition | Положение значений | settings | auto, top, bottom, inside-top, inside-center, inside-bottom | "auto" |
| valueLabelMode | Какие точки подписывать | settings | auto, none, all, ends | — |
| valueLabelCount | Количество подписей | settings | integer minimum 1 maximum 50 | — |
| valueLabelEnds | Подписи на концах ряда | settings | none, both, first, last | — |
| showValueLabelMarkers | Маркеры у подписей значений | settings | boolean | — |
| showStackTotals | Суммы по стопкам | settings (stacked-bar, normalized-stacked-bar, horizontal-stacked-bar, horizontal-normalized-stacked-bar, stacked-area, normalized-stacked-area) | boolean | — |
| valueLabelColorBySeries | Окрашивать значения в цвет ряда | settings | boolean | — |
| valueLabelAutoContrast | Автоконтраст текста значений | settings | boolean | true |
| valueLabelHideOverlap | Скрывать пересекающиеся значения | settings | boolean | true |

## numbers

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| numberLocale | Локаль чисел | settings | ru-RU, en-US | "ru-RU" |
| numberDecimals | Знаков после запятой, null для авто | settings | null / number | null |
| numberOperation | Операция масштабирования чисел | settings | none, divide, multiply | "none" |
| numberFactor | Коэффициент деления или умножения | settings | number minimum 1e-7 | 1 |
| numberPrefix | Префикс чисел | settings | string maxLength 1000000 | "" |
| numberSuffix | Суффикс без пересчёта значений, например % | settings | string maxLength 1000000 | "" |
| yAxisAffixScope | Где показывать единицы Y | settings | all, first, last, edges | "all" |
| xAxisNumberPrefix | Префикс чисел X | settings | string maxLength 1000000 | "" |
| xAxisNumberSuffix | Суффикс чисел X | settings | string maxLength 1000000 | "" |
| xAxisAffixScope | Где показывать единицы X | settings | all, first, last, edges | "all" |
| valueLabelAffixesLinked | Использовать единицы оси для подписей значений | settings | boolean | true |
| valueLabelPrefix | Префикс подписи значения | settings | string | — |
| valueLabelSuffix | Суффикс подписи значения | settings | string | — |
| numberGrouping | Разделять разряды | settings | boolean | true |
| numberZeroLabel | Текст для нулевого значения | settings | string | — |

## bar

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| barValueLabelAbsorption | Переносить значения внутрь столбца при наличии места | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | boolean | false |
| barValueLabelInsidePosition | Положение внутри столбца | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | start, center, end | "end" |
| barValueLabelOutsidePosition | Положение снаружи столбца | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | start, end | "end" |
| barValueLabelAbsorptionPadding | Запас места для подписи | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | number minimum 2 maximum 32 | 10 |
| barCategorySort | Сортировка столбцов | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | none, value-asc, value-desc, name-asc, name-desc | "none" |
| barCategorySortSeries | Ряд для сортировки | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | string maxLength 1000000 | "" |
| barFillColor | Заливка столбцов | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | string | — |
| barWidth | Ширина группы столбцов, % | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | number minimum 10 maximum 100 | 68 |
| barFillOpacity | Непрозрачность столбцов | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | number minimum 0 maximum 1 | 1 |
| barBorderColor | Цвет рамки столбцов | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | string | — |
| barBorderWidth | Толщина рамки столбцов | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | number | 0 |
| barBorderRadius | Скругление столбцов | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | number minimum 0 maximum 80 | 0 |
| barSeriesGap | Интервал между рядами столбцов | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | number | 30 |
| barOrientation | Направление столбцов | settings (bar, stacked-bar, normalized-stacked-bar, waterfall, horizontal-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar) | vertical, horizontal | "vertical" |

## waterfall

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| waterfallShowTotal | Показывать итог водопада | settings (waterfall) | boolean | — |
| waterfallInput | Изменения или накопленные значения | settings (waterfall) | changes, totals | — |
| waterfallGroupField | Поле групп водопада | parameter → roles.group | string maxLength 1000000 | — |
| waterfallSubtotals | Промежуточные итоги | settings (waterfall) | boolean | — |
| waterfallFocusChanges | Выделить изменения | settings (waterfall) | boolean | — |
| waterfallTotalStyle | Стиль итогового столбца | settings (waterfall) | bar, faded | — |
| waterfallTotalLabel | Название итога | settings (waterfall) | string | — |
| waterfallStartColor | Цвет начала | settings (waterfall) | string maxLength 1000000 | — |
| waterfallIncreaseColor | Цвет роста | settings (waterfall) | string | — |
| waterfallDecreaseColor | Цвет снижения | settings (waterfall) | string | — |
| waterfallTotalColor | Цвет итога | settings (waterfall) | string | — |
| waterfallConnectorColor | Цвет соединителей | settings (waterfall) | string | — |
| waterfallShowConnectors | Показывать соединители | settings (waterfall) | boolean | — |
| waterfallConnectorWidth | Толщина соединителей | settings (waterfall) | number minimum 0.5 maximum 12 | — |
| waterfallConnectorType | Штрих соединителей | settings (waterfall) | solid, dashed, dotted | — |
| waterfallConnectorOpacity | Непрозрачность соединителей | settings (waterfall) | number minimum 0 maximum 1 | — |
| waterfallLabelContent | Состав подписи водопада | settings (waterfall) | both, change, cumulative | — |
| waterfallSignMode | Знаки изменений | settings (waterfall) | none, custom, negative-only, plus-minus | — |
| waterfallPositivePrefix | Префикс роста | settings (waterfall) | string | — |
| waterfallNegativePrefix | Префикс снижения | settings (waterfall) | string | — |
| waterfallShowTotalValue | Показывать значение итога | settings (waterfall) | boolean | — |
| waterfallLabelGap | Отступ подписи водопада | settings (waterfall) | number minimum 0 maximum 40 | — |

## series

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| elementStyles | Стили отдельных элементов по ключу редактора | settings | object | {} |
| seriesStyles | Стили по точному имени ряда, включая линии, маркеры и легенду | settings | object | {} |
| seriesOrder | Порядок рядов | settings | массив (string) | — |

## annotations

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| annotationLayout | Геометрия для привязки аннотаций | internal | object | — |
| annotations | Текстовые аннотации из фрагментов | settings | массив (object) | [] |
| decorations | Стрелки, линии и области выделения | settings | массив (object) | — |

## marimekko

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| marimekkoMode | Режим Маримекко | settings (marimekko, marimekko-absolute) | normalized, absolute | — |
| marimekkoWidthField | Поле ширины Маримекко | parameter → roles.width | string maxLength 1000000 | — |
| marimekkoColumnWidth | Ширина колонок Маримекко | settings (marimekko, marimekko-absolute) | number minimum 10 maximum 100 | — |

## butterfly

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| butterflyLeftFields | Поля слева у бабочки | parameter → roles.left | массив (string) | — |
| butterflyRightFields | Поля справа у бабочки | parameter → roles.right | массив (string) | — |
| butterflyCategoryPosition | Положение категорий бабочки | settings (butterfly) | right, left, center | — |
| butterflyLeftBarWidth | Ширина слева | settings (butterfly) | number minimum 10 maximum 100 | — |
| butterflyRightBarWidth | Ширина справа | settings (butterfly) | number minimum 10 maximum 100 | — |

## area

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| areaFillOpacity | Непрозрачность области | settings (stream-graph, area, stacked-area, normalized-stacked-area) | number minimum 0 maximum 1 | 1 |

## stream

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| streamBaseline | Базовая линия потока | settings (stream-graph) | wiggle, centered | — |
| streamOrder | Порядок слоёв потока | settings (stream-graph) | inside-out, data | — |
| streamSmooth | Сглаживание потока | settings (stream-graph) | boolean | — |

## directLabels

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| directLabelWrap | Перенос прямых подписей | settings (marimekko, marimekko-absolute, stacked-bar, normalized-stacked-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, line, spline, step-line, indexed-line, seasonal-line, slope, bump, moving-average-line, moving-average-scatter, range-line, step-range-line, confidence-line, stream-graph, area, stacked-area, normalized-stacked-area) | boolean | — |
| directLabelMaxWidth | Предельная ширина прямой подписи | settings (marimekko, marimekko-absolute, stacked-bar, normalized-stacked-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, line, spline, step-line, indexed-line, seasonal-line, slope, bump, moving-average-line, moving-average-scatter, range-line, step-range-line, confidence-line, stream-graph, area, stacked-area, normalized-stacked-area) | number minimum 40 maximum 600 | — |
| directLabelPositions | Позиции прямых подписей | settings (marimekko, marimekko-absolute, stacked-bar, normalized-stacked-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, line, spline, step-line, indexed-line, seasonal-line, slope, bump, moving-average-line, moving-average-scatter, range-line, step-range-line, confidence-line, stream-graph, area, stacked-area, normalized-stacked-area) | object | — |
| showDirectLabels | Прямые подписи у линий | settings (marimekko, marimekko-absolute, stacked-bar, normalized-stacked-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, line, spline, step-line, indexed-line, seasonal-line, slope, bump, moving-average-line, moving-average-scatter, range-line, step-range-line, confidence-line, stream-graph, area, stacked-area, normalized-stacked-area) | boolean | false |
| directLabelText | Шрифт прямых подписей | settings (marimekko, marimekko-absolute, stacked-bar, normalized-stacked-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, line, spline, step-line, indexed-line, seasonal-line, slope, bump, moving-average-line, moving-average-scatter, range-line, step-range-line, confidence-line, stream-graph, area, stacked-area, normalized-stacked-area) | object | {"fontFamily":"Onest, sans-serif","size":19,"color":"#2b2b2b","weight":600,"italic":false,"lineHeight":120,"align":"left"} |
| directLabelGap | Отступ прямых подписей | settings (marimekko, marimekko-absolute, stacked-bar, normalized-stacked-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, line, spline, step-line, indexed-line, seasonal-line, slope, bump, moving-average-line, moving-average-scatter, range-line, step-range-line, confidence-line, stream-graph, area, stacked-area, normalized-stacked-area) | number minimum 4 maximum 80 | 16 |
| showDirectLabelLines | Соединять прямые подписи с линиями | settings (marimekko, marimekko-absolute, stacked-bar, normalized-stacked-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, line, spline, step-line, indexed-line, seasonal-line, slope, bump, moving-average-line, moving-average-scatter, range-line, step-range-line, confidence-line, stream-graph, area, stacked-area, normalized-stacked-area) | boolean | false |
| directLabelLineWidth | Толщина выносок | settings (marimekko, marimekko-absolute, stacked-bar, normalized-stacked-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, line, spline, step-line, indexed-line, seasonal-line, slope, bump, moving-average-line, moving-average-scatter, range-line, step-range-line, confidence-line, stream-graph, area, stacked-area, normalized-stacked-area) | number minimum 0.5 maximum 5 | 1 |
| directLabelLineType | Штрих выносок | settings (marimekko, marimekko-absolute, stacked-bar, normalized-stacked-bar, butterfly, horizontal-stacked-bar, horizontal-normalized-stacked-bar, lollipop, horizontal-lollipop, dumbbell, dot-plot, line, spline, step-line, indexed-line, seasonal-line, slope, bump, moving-average-line, moving-average-scatter, range-line, step-range-line, confidence-line, stream-graph, area, stacked-area, normalized-stacked-area) | solid, dashed, dotted | "solid" |

## interval

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| intervalFillOpacity | Непрозрачность интервала | settings (range-line, step-range-line, confidence-line) | number minimum 0 maximum 1 | 0.18 |
| intervalFillMode | Правило заливки интервала | settings (range-line, step-range-line, confidence-line) | custom, by-bound | — |
| intervalFillColor | Цвет заливки интервала | settings (range-line, step-range-line, confidence-line) | string | — |
| intervalShowMainValues | Значения основной линии интервала | settings (range-line, step-range-line, confidence-line) | boolean | — |
| intervalShowBoundValues | Значения границ интервала | settings (range-line, step-range-line, confidence-line) | boolean | — |
| rangeLowerField | Поле нижней границы | parameter → roles.lower | string | — |
| rangeUpperField | Поле верхней границы | parameter → roles.upper | string | — |
| intervalGroups | Группы основной линии и границ | parameter → roles.intervals | массив (object) | — |

## dumbbell

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| dumbbellStartField | Начальное поле сравнения | parameter → roles.start | string | — |
| dumbbellEndField | Конечное поле сравнения | parameter → roles.end | string | — |
| dumbbellOrientation | Направление сравнения | settings (dumbbell, dot-plot, arrow-plot) | vertical, horizontal | — |
| dumbbellShowDifference | Показывать разницу | settings (dumbbell, dot-plot, arrow-plot) | boolean | — |
| dumbbellDifferenceFormat | Формат разницы | settings (dumbbell, dot-plot, arrow-plot) | absolute, percent | — |
| dumbbellDifferencePosition | Положение разницы | settings (dumbbell, dot-plot, arrow-plot) | start, end, middle | — |
| dumbbellPercentDecimals | Точность процентов | settings (dumbbell, dot-plot, arrow-plot) | number minimum 0 maximum 6 | — |
| dumbbellShowStartValue | Показать начальное значение | settings (dumbbell, dot-plot, arrow-plot) | boolean | — |
| dumbbellShowEndValue | Показать конечное значение | settings (dumbbell, dot-plot, arrow-plot) | boolean | — |
| dumbbellConnectorColor | Цвет соединителя | settings (dumbbell, dot-plot, arrow-plot) | string | — |
| dumbbellConnectorWidth | Ширина соединителя | settings (dumbbell, dot-plot, arrow-plot) | number minimum 0.5 maximum 12 | — |
| dumbbellConnectorOpacity | Непрозрачность соединителя | settings (dumbbell, dot-plot, arrow-plot) | number minimum 0.05 maximum 1 | — |
| dumbbellConnectorType | Штрих соединителя | settings (dumbbell, dot-plot, arrow-plot) | solid, dashed, dotted | — |
| dumbbellColorByChange | Цвет по знаку изменения | settings (dumbbell, dot-plot, arrow-plot) | boolean | — |
| dumbbellIncreaseColor | Цвет роста | settings (dumbbell, dot-plot, arrow-plot) | string | — |
| dumbbellDecreaseColor | Цвет снижения | settings (dumbbell, dot-plot, arrow-plot) | string | — |
| dumbbellNeutralColor | Цвет без изменений | settings (dumbbell, dot-plot, arrow-plot) | string | — |
| dumbbellSort | Критерий сортировки | settings (dumbbell, dot-plot, arrow-plot) | none, start, end, difference | — |
| dumbbellSortDirection | Направление сортировки | settings (dumbbell, dot-plot, arrow-plot) | asc, desc | — |

## bump

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| bumpMode | Режим ранжирования | settings (bump) | rank, value | — |
| bumpRankDirection | Направление рангов | settings (bump) | asc, desc | — |
| bumpShowStartLabels | Подписи начальных рангов | settings (bump) | boolean | — |
| bumpSmooth | Сглаживание рангов | settings (bump) | boolean | — |

## seasonal

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| seasonalAccentYears | Акцентные годы | settings (seasonal-line) | массив (string) | — |
| seasonalMutedColor | Цвет остальных лет | settings (seasonal-line) | string | — |
| seasonalMutedOpacity | Непрозрачность остальных лет | settings (seasonal-line) | number minimum 0.1 maximum 1 | — |

## movingAverage

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| movingAverageWindow | Окно скользящего среднего | settings (moving-average-line, moving-average-scatter) | number minimum 2 maximum 365 | 12 |
| movingAverageMinObservations | Минимум наблюдений в окне | settings (moving-average-line, moving-average-scatter) | integer maximum 9007199254740991 exclusiveMinimum 0 | — |
| movingAverageDayOfYear | Расчёт по дню года | settings (moving-average-line, moving-average-scatter) | boolean | — |
| movingAverageRawOpacity | Непрозрачность исходных данных | settings (moving-average-line, moving-average-scatter) | number minimum 0.05 maximum 0.8 | 0.22 |

## heatmap

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| heatmapYField | Поле строк тепловой карты | internal | string | — |
| calendarHeatmapLayout | Разметка календаря | settings (calendar-heatmap) | weeks, month-days, month-years | — |
| calendarSquareCells | Квадратные ячейки календаря | settings (calendar-heatmap) | boolean | — |
| heatmapLowColor | Цвет минимума | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | string maxLength 1000000 | "#2c6aa8" |
| heatmapMidColor | Цвет середины | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | string maxLength 1000000 | "#f5f5f2" |
| heatmapHighColor | Цвет максимума | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | string maxLength 1000000 | "#c83e4d" |
| heatmapScaleMode | Тип цветовой шкалы | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | sequential, diverging, logarithmic | "diverging" |
| heatmapMidpoint | Середина цветовой шкалы | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | number | 0 |
| heatmapShowScale | Показывать шкалу | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | boolean | true |
| colorScaleLengthPercent | Длина цветовой шкалы, % | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | number minimum 10 maximum 100 | — |
| colorScaleThickness | Толщина цветовой шкалы | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | number minimum 2 maximum 48 | — |
| heatmapScalePosition | Сторона шкалы | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | right, top, bottom, left | "right" |
| heatmapScaleMin | Минимум шкалы | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | null / number | — |
| heatmapScaleMax | Максимум шкалы | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | null / number | — |
| heatmapCellGap | Зазор ячеек | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | number minimum 0 maximum 12 | 1 |
| heatmapRowSort | Сортировка строк | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | none, average, min, max, last | "none" |
| heatmapRowSortDirection | Направление сортировки строк | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | ascending, descending | "descending" |
| heatmapMissingColor | Цвет пропусков | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | string maxLength 1000000 | "#e8e7eb" |
| heatmapMissingLabel | Метка пропусков | settings (calendar-heatmap, heatmap, map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | string maxLength 1000000 | "—" |

## waffle

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| waffleLabelPosition | Положение подписей вафельной диаграммы | settings (waffle) | right, inside, legend | — |
| waffleLabelColor | Цвет подписей | settings (waffle) | auto, text, category | — |
| waffleLabelBackground | Фон подписей | settings (waffle) | boolean | — |
| waffleShowValues | Показать значения | settings (waffle) | boolean | — |
| waffleFillDirection | Направление заполнения | settings (waffle) | top, bottom, corner | — |
| waffleCorner | Начальный угол сетки | settings (waffle) | top-left, top-right, bottom-left, bottom-right | — |
| waffleCellValue | Значение ячейки | settings (waffle) | number minimum 0.000001 | — |
| waffleCellLayout | Вычисленная геометрия ячеек | internal | object | — |
| waffleShowUnitLegend | Показать обозначение единицы | settings (waffle) | boolean | — |
| waffleUnitLegendPosition | Положение обозначения | settings (waffle) | right, top, bottom, left | — |
| waffleUnitLabel | Название единицы | settings (waffle) | string | — |
| waffleUnitLegendText | Шрифт обозначения | settings (waffle) | object | — |
| waffleDescriptionText | Шрифт описания | settings (waffle) | object | — |
| waffleColumns | Число столбцов | settings (waffle) | number minimum 1 maximum 100 | — |
| waffleRows | Число строк | settings (waffle) | number minimum 1 maximum 100 | — |
| waffleGap | Зазор ячеек | settings (waffle) | number minimum 0 maximum 16 | — |
| waffleRadius | Скругление ячеек | settings (waffle) | number minimum 0 maximum 50 | — |

## pie

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| pieInnerRadius | Внутренний радиус круга | settings (pie, donut) | number | — |
| pieStartAngle | Начальный угол секторов | settings (pie, donut) | number minimum 0 maximum 359 | — |
| pieLabelPosition | Положение подписей секторов | settings (pie, donut) | outside, inside | — |
| pieValueFormat | Формат значений секторов | settings (pie, donut) | both, absolute, percent | — |
| pieShowNames | Названия секторов | settings (pie, donut) | boolean | — |

## map

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| mapShowNames | Названия регионов | settings (map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | boolean | — |
| mapLabelFormat | Формат меток карты | settings (map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | name, code | — |
| mapBorderColor | Цвет границ карты | settings (map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | string | — |
| mapBorderWidth | Толщина границ карты | settings (map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | number minimum 0 maximum 5 | — |
| mapTileGap | Зазор плиток карты | settings (map-russia, map-usa, map-europe, map-world, tilemap-russia, tilemap-usa, tilemap-europe, tilemap-world) | number minimum 0 maximum 30 | — |

## sankey

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| sankeyTargetField | Поле назначения потока | parameter → roles.target | string | — |
| sankeyOrientation | Направление потоков | settings (sankey) | vertical, horizontal | — |
| sankeyNodeWidth | Ширина узла | settings (sankey) | number minimum 1 maximum 40 | — |
| sankeyNodeGap | Зазор узлов | settings (sankey) | number minimum 0 maximum 100 | — |
| sankeyLinkOpacity | Непрозрачность связей | settings (sankey) | number minimum 0 maximum 1 | — |
| sankeyCurvature | Кривизна связей | settings (sankey) | number | — |
| sankeyLinkColor | Режим цвета связей | settings (sankey) | single, source, target | — |
| sankeyUniformLinkColor | Единый цвет связей | settings (sankey) | string maxLength 1000000 | — |
| sankeyLabelPosition | Положение подписей узлов | settings (sankey) | outside, inside | — |
| sankeyCompactLabels | Компактные подписи | settings (sankey) | boolean | — |
| sankeyShowNames | Названия узлов | settings (sankey) | boolean | — |
| sankeyPercentBase | База расчёта процентов | settings (sankey) | total, parent | — |
| sankeyValueFormat | Формат значений | settings (sankey) | both, absolute, percent | — |
| sankeyLabelColorByCategory | Подписи в цвет категорий | settings (sankey) | boolean | — |
| sankeyNodeAlign | Выравнивание узлов | settings (sankey) | left, justify | — |

## treemap

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| treemapSubcategoryField | Поле подкатегорий | parameter → roles.subcategory | string | — |
| treemapGap | Зазор прямоугольников | settings (treemap) | number minimum 0 maximum 16 | 2 |
| treemapGroupGap | Зазор групп | settings (treemap) | number minimum 0 maximum 24 | 5 |
| treemapShowGroupLabels | Названия групп | settings (treemap) | boolean | true |
| treemapShowLeafLabels | Названия элементов | settings (treemap) | boolean | true |
| treemapShowGroupValues | Значения групп | settings (treemap) | boolean | true |
| treemapShowLeafValues | Значения элементов | settings (treemap) | boolean | false |
| treemapGroupLabelPosition | Положение подписей групп | settings (treemap) | center, top-left, top-center, top-right, center-left, center-right, bottom-left, bottom-center, bottom-right | "top-left" |
| treemapLabelPosition | Положение подписей элементов | settings (treemap) | center, top-left, top-center, top-right, center-left, center-right, bottom-left, bottom-center, bottom-right | "bottom-right" |
| treemapGroupText | Шрифт групп | settings (treemap) | object | {"fontFamily":"Onest, sans-serif","size":16,"color":"#2b2b2b","weight":700,"italic":false,"lineHeight":120,"align":"left"} |
| treemapLeafText | Шрифт элементов | settings (treemap) | object | {"fontFamily":"Onest, sans-serif","size":14,"color":"#2b2b2b","weight":400,"italic":false,"lineHeight":120,"align":"left"} |
| treemapGroupOrder | Порядок групп | settings (treemap) | массив (string) | — |
| treemapLeafOrder | Порядок элементов | settings (treemap) | object | — |
| treemapHiddenCategories | Скрытые категории | settings (treemap) | массив (string) | [] |
| treemapValueFormat | Формат значений дерева | settings (treemap) | absolute, percent | "absolute" |

## scatter

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| scatterOrderField | Поле порядка точек | parameter → roles.order | string | — |
| scatterOrderDirection | Направление обхода | settings (connected-scatter) | asc, desc | — |
| scatterConnectionWidth | Толщина линии между точками | settings (connected-scatter) | number minimum 0.5 maximum 12 | — |
| scatterConnectionType | Штрих линии между точками | settings (connected-scatter) | solid, dashed, dotted | — |
| scatterConnectionOpacity | Непрозрачность линии между точками | settings (connected-scatter) | number minimum 0 maximum 1 | — |
| scatterLabelField | Поле подписей точек | parameter → roles.label | string | — |
| scatterSizeField | Поле размера пузырьков | parameter → roles.size | string | — |
| scatterColorField | Поле цвета точек | parameter → roles.color | string | — |
| scatterPointSize | Размер точки | settings (scatter, connected-scatter, bubble) | number | 10 |
| scatterSizeMin | Минимальный размер пузырька | settings (bubble) | number minimum 2 maximum 80 | 6 |
| scatterSizeMax | Максимальный размер пузырька | settings (bubble) | number minimum 4 maximum 120 | 42 |
| scatterSizeLegend | Легенда размера | settings (bubble) | boolean | true |
| scatterSizeLegendTitle | Заголовок легенды размера | settings (bubble) | string maxLength 1000000 | "Размер" |
| scatterSizeLegendPosition | Положение легенды размера | settings (bubble) | top-left, top-right, bottom-left, bottom-right | "top-left" |
| scatterOpacity | Непрозрачность точек | settings (scatter, connected-scatter, bubble) | number minimum 0 maximum 1 | 0.78 |
| scatterBorderWidth | Толщина контура точки | settings (scatter, connected-scatter, bubble) | number | 1 |
| scatterHollow | Полые точки | settings (scatter, connected-scatter, bubble) | boolean | false |
| scatterShowLabels | Показывать подписи точек | settings (scatter, connected-scatter, bubble) | boolean | false |
| scatterLabelPosition | Положение меток точек | settings (scatter, connected-scatter, bubble) | right, auto, top, bottom, left | "auto" |
| scatterTrendline | Показать тренд | settings (scatter, connected-scatter, bubble) | boolean | false |
| scatterTrendColor | Цвет тренда | settings (scatter, connected-scatter, bubble) | string | — |
| scatterTrendWidth | Толщина тренда | settings (scatter, connected-scatter, bubble) | number minimum 0.5 maximum 8 | 2 |
| scatterTrendType | Штрих тренда | settings (scatter, connected-scatter, bubble) | solid, dashed, dotted | "dashed" |
| scatterTrendBand | Полоса тренда | settings (scatter, connected-scatter, bubble) | boolean | false |
| scatterTrendBandOpacity | Непрозрачность полосы | settings (scatter, connected-scatter, bubble) | number minimum 0.02 maximum 1 | 0.12 |
| scatterXReference | Опорная линия X | settings (scatter, connected-scatter, bubble) | null / number | null |
| scatterYReference | Опорная линия Y | settings (scatter, connected-scatter, bubble) | null / number | null |
| scatterReferenceColor | Цвет опорных линий | settings (scatter, connected-scatter, bubble) | string maxLength 1000000 | "#8a8791" |
| scatterReferenceWidth | Толщина опорных линий | settings (scatter, connected-scatter, bubble) | number minimum 0.5 maximum 8 | 1.5 |
| scatterReferenceType | Штрих опорных линий | settings (scatter, connected-scatter, bubble) | solid, dashed, dotted | "dashed" |
| scatterQuadrants | Разметить квадранты | settings (scatter, connected-scatter, bubble) | boolean | false |
| scatterQuadrantColors | Цвета квадрантов | settings (scatter, connected-scatter, bubble) | массив (string maxLength 1000000) | ["#dfeee8","#e7eef8","#f8e5e3","#f2eadb"] |
| scatterQuadrantLabels | Подписи квадрантов | settings (scatter, connected-scatter, bubble) | массив (string maxLength 1000000) | ["","","",""] |
| scatterDiagonal | Показать диагональ | settings (scatter, connected-scatter, bubble) | boolean | false |
| scatterDiagonalColor | Цвет диагонали | settings (scatter, connected-scatter, bubble) | string maxLength 1000000 | "#8a8791" |
| scatterDiagonalWidth | Толщина диагонали | settings (scatter, connected-scatter, bubble) | number | 1.5 |
| scatterDiagonalType | Штрих диагонали | settings (scatter, connected-scatter, bubble) | solid, dashed, dotted | "dashed" |

## distribution

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| distributionLabelField | Поле подписей распределения | parameter → roles.label | string | — |
| distributionShowLabels | Показывать подписи распределения | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | boolean | false |
| distributionLabelPosition | Положение подписей распределения | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | right, top, bottom, left | "right" |
| distributionGroupField | Поле группировки распределения | parameter → roles.group | string | — |
| distributionLayoutMode | Режим группировки | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | categories, measures | "measures" |
| distributionCategoryOrder | Порядок категорий | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | массив (string) | [] |
| distributionCategoryStyles | Стили категорий | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | object | {} |
| distributionOrientation | Направление распределения | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | vertical, horizontal | "horizontal" |
| distributionPointSize | Размер наблюдений | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 3 maximum 30 | 8 |
| distributionPointOpacity | Непрозрачность наблюдений | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 0.1 maximum 1 | 0.4 |
| distributionTickWidth | Толщина штриха наблюдений | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 0.5 maximum 8 | 2 |
| distributionJitter | Разброс точек | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 0 maximum 0.45 | 0.32 |
| distributionWidth | Ширина распределения | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 15 maximum 90 | 72 |
| distributionBandwidth | Ширина окна плотности | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 0.04 maximum 0.5 | 0.14 |
| distributionViolinMode | Режим скрипичной диаграммы | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | split, half, full | "full" |
| distributionViolinSummaryMode | Сводка внутри скрипки | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | box, lines | "box" |
| distributionViolinShowWhiskers | Показать усы | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | boolean | true |
| distributionViolinHalfSide | Сторона полускрипки | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | first, second | "second" |
| distributionViolinSplitFirst | Первая часть скрипки | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | string | — |
| distributionViolinSplitSecond | Вторая часть скрипки | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | string | — |
| distributionRaincloudPointMode | Размещение точек дождевого облака | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | overlay, separate | "overlay" |
| distributionShowPoints | Показать наблюдения | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | boolean | true |
| distributionShowAllPoints | Показать все наблюдения | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | boolean | false |
| distributionShowMedian | Показать медиану | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | boolean | — |
| distributionSummaryStatistic | Сводная статистика | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | median, mean | "median" |
| distributionSummaryWidth | Толщина отметки статистики | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 0.5 maximum 12 | 3 |
| distributionSummaryLength | Длина отметки статистики | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 20 maximum 200 | 100 |
| distributionShowOutliers | Показать выбросы | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | boolean | true |
| distributionHistogramUnit | Единицы гистограммы | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | count, percent | — |
| distributionFrequencyDomain | Общая шкала частот панелей | internal | object | — |
| distributionBinCount | Число интервалов | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 3 maximum 80 | 12 |
| distributionHistogramMin | Минимум гистограммы | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | null / number | null |
| distributionHistogramMax | Максимум гистограммы | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | null / number | null |
| distributionHistogramLabels | Подписи интервалов | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | none, count, range | "none" |
| distributionHistogramRangeDecimals | Точность границ интервалов | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 0 maximum 6 | 1 |
| distributionDensityFillOpacity | Непрозрачность плотности | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 0 maximum 1 | 0.2 |
| distributionRidgelineOverlap | Перекрытие гребней | settings (boxplot, violinplot, raincloud, histogram, kde-plot, ridgeline, beeswarm, strip-plot, jitter-plot, counts-plot, barcode-plot) | number minimum 0 maximum 300 | 35 |

## grid

| Поле | Назначение | Доступ | Тип и ограничения | По умолчанию |
|---|---|---|---|---|
| showHorizontalGrid | Горизонтальная сетка | settings | boolean | true |
| showVerticalGrid | Вертикальная сетка | settings | boolean | false |
| gridColor | Цвет сетки | settings | string maxLength 1000000 | "#d9d7df" |
| gridWidth | Толщина сетки | settings | number minimum 0.5 maximum 8 | 1 |
| gridType | Штрих сетки | settings | solid, dashed, dotted | "solid" |
| showZeroLine | Показывать нулевую линию | settings | boolean | false |
| zeroLineColor | Цвет нулевой линии | settings | string maxLength 1000000 | "#8a8791" |
| zeroLineWidth | Толщина нулевой линии | settings | number minimum 0.5 | 1 |
| zeroLineType | Штрих нулевой линии | settings | solid, dashed, dotted | "solid" |
