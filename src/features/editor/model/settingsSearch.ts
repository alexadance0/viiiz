export interface SettingsSearchEntry {
  id: string
  category: string
  categoryLabel: string
  title: string
  path: string[]
  keywords: string
  kind: 'control' | 'group' | 'tab'
}

const stopWords = new Set('как сделать можно хочу надо нужно поменять изменить настроить настройка настройки для чтобы мне на в и с по у от это эту все над под со из до к об о при за через ли или не где показать включить отключить убрать скрыть увеличить уменьшить увеличь уменьши добавить поменяй измени настрой'.split(' '))
const concepts = [
  'цвет цвета окраска раскраска расцветка покрасить color colour rgb hex',
  'палитра palette сочетание гамма',
  'шрифт текст типографика буквы font text shrift',
  'размер величина кегль крупнее мельче больше меньше побольше поменьше size',
  'толщина толстый тонкий толще тоньше жирность thickness stroke',
  'ширина шире уже width', 'высота выше ниже height',
  'прозрачность прозрачнее прозрачный полупрозрачный непрозрачность opacity alpha',
  'фон подложка background backgroundcolor',
  'заголовок название шапка title heading', 'подзаголовок subtitle',
  'подпись подписи надпись метка labels label',
  'легенда обозначения legend', 'значение значения число числа цифры value values',
  'ось оси шкала шкалы axis axes scale',
  'диапазон границы предел пределы range bounds',
  'минимум минимальный min minimum начало нижний', 'максимум максимальный max maximum конец верхний',
  'шаг деления интервал частота step ticks',
  'сетка grid', 'пунктир пунктирный штриховой dashed dash',
  'линия линии кривая line curve', 'маркер маркеры точка точки marker dots point',
  'столбец столбцы столбик столбики полоса полосы bar bars',
  'отступ отступы расстояние расстояния промежуток промежутки padding margin gap spacing',
  'поворот наклон вращение rotate rotation angle',
  'выравнивание расположение позиция размещение alignment position',
  'накопление накопительный stacked stacking', 'сортировка порядок sort order',
  'аннотация пояснение сноска annotation', 'комментарий примечание note comment',
  'источник авторство ссылка source credit', 'холст canvas',
  'колонка колонки столбец столбцы columns column', 'ряд ряды строка строки rows row series',
  'процент проценты доля доли percent percentage',
  'жирный полужирный начертание bold weight', 'курсив наклонный italic',
  'межстрочный интерлиньяж lineheight',
  'округление округлить десятичные дробные запятая decimals rounding',
  'скругление скруглить углы закругление radius rounded',
  'формат форматирование запись format formatting',
  'логарифм логарифмическая логарифмический logarithmic log',
  'дата даты время период календарь date time period', 'сброс сбросить вернуть reset',
  'левая левый left', 'правая правый right',
]

export const normalizeSettingsText = (text: string) => text.toLocaleLowerCase('ru-RU').replaceAll('ё', 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const stem = (word: string) => word.length > 3 ? word.replace(/(иями|ями|ами|ого|ему|ыми|ими|ая|яя|ое|ее|ые|ие|ий|ый|ой|ов|ев|ам|ям|ах|ях|ом|ем|ую|юю|а|я|ы|и|у|ю|е|о)$/u, '') : word
const tokens = (text: string) => normalizeSettingsText(text).split(' ').filter(Boolean).map(stem)
const conceptTokens = concepts.map((words) => new Set(tokens(words)))
const keyboard = new Map([...'qwertyuiop[]asdfghjkl;\'zxcvbnm,.'].map((letter, index) => [letter, [...'йцукенгшщзхъфывапролджэячсмитьбю'][index]]))
const fixKeyboard = (text: string) => [...text.toLowerCase()].map((letter) => keyboard.get(letter) ?? letter).join('')

/** Adjacent transpositions count as one typo; inputs are bounded by the search field. */
function distance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) rows[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
  }
  return rows[a.length][b.length]
}

function similarity(query: string, word: string): number {
  if (query === word) return 100
  if (query.length >= 3 && (word.startsWith(query) || query.startsWith(word) && word.length >= 4)) return 86
  if (conceptTokens.some((group) => group.has(query) && group.has(word))) return 80
  if (query.length < 4 || word.length < 4 || Math.abs(query.length - word.length) > 2) return 0
  const edits = distance(query, word)
  return edits === 1 ? 70 : edits === 2 && Math.min(query.length, word.length) >= 6 ? 52 : 0
}

export function searchSettings(entries: SettingsSearchEntry[], query: string) {
  const normalized = normalizeSettingsText(query.slice(0, 120))
  const words = normalized.split(' ').filter((word) => word && !stopWords.has(word)).slice(0, 10)
  if (!words.length) return []
  const cache = new Map<string, number>()
  const match = (query: string, word: string) => {
    const key = `${query}:${word}`
    if (!cache.has(key)) cache.set(key, similarity(query, word))
    return cache.get(key)!
  }
  return entries.map((entry) => {
    const title = tokens(entry.title), context = tokens([entry.categoryLabel, ...entry.path].join(' ')), keywords = tokens(entry.keywords)
    let matched = 0
    const total = words.reduce((sum, word) => {
      const variants = [...new Set([stem(word), ...tokens(fixKeyboard(word))])]
      const best = (document: string[], weight: number) => Math.max(0, ...variants.flatMap((variant) => document.map((token) => match(variant, token) * weight)))
      const score = Math.max(best(title, 1), best(context, .78), best(keywords, .6))
      if (score) matched++
      return sum + score
    }, 0)
    const coverage = matched / words.length
    const exact = normalizeSettingsText(entry.title).includes(normalized)
    const score = total / words.length * coverage ** 2 + (exact ? 35 : 0) + (matched === words.length ? 8 : 0) + (entry.kind === 'control' ? 2 : 0)
    return { ...entry, score, related: !exact && !title.some((word) => words.includes(word)) }
  }).filter((entry) => entry.score >= 32).sort((a, b) => b.score - a.score || a.path.length - b.path.length)
}
