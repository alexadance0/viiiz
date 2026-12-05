# Виииз

Браузерный редактор визуализаций: импорт CSV/XLSX/Parquet/публичных Google Sheets, настройка сравнительных, трендовых, иерархических, матричных и распределительных графиков, экспорт PNG/SVG.

Двойные оси поддерживают сочетания линий со столбцами или областями, отдельные шкалы и форматы чисел, а также накопление внутри каждой стороны. [Описание типа и архитектуры](docs/dual-axis-chart.md).

На этапе проверки доступны преобразования данных с предпросмотром: фильтры по категориям и числам, вычисляемые столбцы, агрегация нескольких показателей, изменения, индекс, заполнение пропусков, сглаживание и диапазон дат. [Описание поведения](docs/data-transformations.md).

В сетке графиков ширину колонок и высоту рядов можно менять разделителями на холсте на этапе оформления. Пропорции сохраняются в проекте и экспорте; перетаскивание отменяется одним действием. Разделители поддерживают стрелки клавиатуры, Escape отменяет перетаскивание, двойной клик делит соседние области поровну. Ручное изменение высоты отключает автоматическую подгонку под число категорий; кнопка «Сбросить пропорции» возвращает одинаковые размеры.

## Запуск

```bash
export PATH="$HOME/.local/node-v24.18.0/bin:$PATH"
npm install
npm run dev
```

## Архитектура

- `src/core/importers.ts` — адаптеры источников данных.
- `src/entities/chart/model` — `ChartDocument`, семейные chart specs, semantic scene elements, стабильные IDs и legacy-config adapters.
- `src/features/chart-layout` — геометрия, semantic spacing, reservations, frame/axis/text/guide contracts.
- `src/features/chart-types` — каталог и постепенно выделяемые компиляторы семейств графиков.
- `src/features/chart-renderer/echarts` — адаптер semantic scene в ECharts с динамической загрузкой модулей.
- `src/components/ChartCanvas.tsx` — orchestration рендера, feedback lifecycle и editor overlays.
- `src/features/chart-export` — PNG/SVG serialization и embedding шрифтов.
- `src/core/chartRegistry.ts` — переходный реестр/dispatch; старый `buildOption` сохранён как deprecated compatibility boundary до завершения миграции семейств.

Поток рендера: editor config → `ChartDocument` → `ChartPlugin.compile` → `ChartScene` → layout/renderer. Обычные bar/stacked/horizontal-bar, basic line/spline/step-line, area/stacked-area, indexed/seasonal trends, Slope, smoothing, interval, Scatter/Bubble и все одиннадцать Distribution видов используют native semantic scene. Box/Violin/Raincloud/Ridgeline компилируют renderer-neutral summary/density layers, а Histogram/KDE — frequency layers с непрерывными осями значения и частоты/плотности. Новый график добавляется семантическим plugin compiler и регистрацией в `chartRegistry`; UI выбора строится из реестра и semantic capabilities.
