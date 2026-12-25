import { editorialRules } from './editorial'
import { visualCases } from './visual'
import type { ChartConfig, ChartKind } from '../../core/types'

export type Family = 'circle' | 'bars' | 'lines' | 'areas'
export type Principle = {
  id:string
  visual?:typeof visualCases[string]
  source:string
  family:Family
  advice:string
  why:string
  exception:string
  example:string
  settings:(keyof ChartConfig)[]
  alternatives:ChartKind[]
}

// Original Viiiz editorial guidance and illustrative scenarios. Source numbers
// are stable citations, not weights or globally unique rule identifiers.
function addTwo(n:number, family:Family, advice:string, why:string, exception:string,
  example:string, settings:Principle['settings'], alternatives:ChartKind[]=[]):Principle {
  return {id:'addtwo-'+n,source:articles[n],visual:visualCases['addtwo-'+n],family,advice,why,exception,example,settings,alternatives}
}

const articles:Record<number,string>={
  1:'https://www.addtwodigital.com/add-two-blog/2021/3/1/rule-1',
  2:'https://www.addtwodigital.com/add-two-blog/2021/3/1/rule2',
  3:'https://www.addtwodigital.com/add-two-blog/2021/2/13/rule-3-not-too-many-wedges-not-too-few',
  4:'https://www.addtwodigital.com/add-two-blog/2021/2/14/rule-4-the-values-in-your-pie-chart-should-add-up-to-100',
  5:'https://www.addtwodigital.com/add-two-blog/2021/2/15/rule-5-start-your-pie-chart-at-12-oclock-and-go-clockwise',
  6:'https://www.addtwodigital.com/add-two-blog/2021/2/15/rule-6-arrange-your-pie-chart-slices-from-largest-to-smallest',
  7:'https://www.addtwodigital.com/add-two-blog/2021/2/21/rule-7-no-exploding-pies',
  8:'https://www.addtwodigital.com/add-two-blog/2021/2/23/rule-8-limit-the-number-of-colours-you-use-in-your-pie-charts',
  9:'https://www.addtwodigital.com/add-two-blog/2021/2/27/rule-9-give-your-pie-charts-a-key-or-legend',
  10:'https://www.addtwodigital.com/add-two-blog/2021/2/27/rule-10-no-multiple-pies',
  11:'https://www.addtwodigital.com/add-two-blog/2021/3/20/rule-11-dont-chain-or-nest-pie-charts',
  12:'https://www.addtwodigital.com/add-two-blog/2021/3/21/rule-12-no-3d-pies',
  13:'https://www.addtwodigital.com/add-two-blog/2021/4/6/rule-13-dont-decorate-your-pies',
  14:'https://www.addtwodigital.com/add-two-blog/2021/4/19/rule-14-no-proportionally-sized-pies',
  15:'https://www.addtwodigital.com/add-two-blog/2021/4/26/rule-15-dont-use-doughnut-charts',
  16:'https://www.addtwodigital.com/add-two-blog/2021/5/17/rule-16-if-in-doubt-use-a-bar-chart',
  17:'https://www.addtwodigital.com/add-two-blog/2021/6/16/rule-17-not-too-many-bars',
  18:'https://www.addtwodigital.com/add-two-blog/2021/7/12/rule-18-dont-use-multi-coloured-bars',
  19:'https://www.addtwodigital.com/add-two-blog/2021/7/27/rule-19-arrange-your-bars-from-largest-to-smallest',
  20:'https://www.addtwodigital.com/add-two-blog/2021/8/2/rule-20-keep-a-sensible-gap-between-the-bars',
  21:'https://www.addtwodigital.com/add-two-blog/2021/8/2/rule-21-bar-charts-need-a-key',
  22:'https://www.addtwodigital.com/add-two-blog/2021/8/2/rule-22-no-rounded-pointed-or-decorated-bars',
  23:'https://www.addtwodigital.com/add-two-blog/2021/8/3/rule-23-no-3d-bars',
  24:'https://www.addtwodigital.com/add-two-blog/2021/8/18/rule-24-label-your-bars-and-axes',
  25:'https://www.addtwodigital.com/add-two-blog/2021/9/26/rule-25-always-start-your-bar-charts-at-zero',
  26:'https://www.addtwodigital.com/add-two-blog/2021/11/1/rule-26-dont-use-broken-axes-or-bars',
  27:'https://www.addtwodigital.com/add-two-blog/2021/11/12/rule-27-no-unnecessary-lines-on-bar-charts',
  28:'https://www.addtwodigital.com/add-two-blog/2021/11/19/rule-28-use-a-clustered-column-to-show-multiple-series',
  29:'https://www.addtwodigital.com/add-two-blog/2021/12/10/rule-29-use-log-scales-for-many-kinds-of-variables',
  30:'https://www.addtwodigital.com/add-two-blog/2022/1/28/rule-30-a-line-chart-should-only-show-change-over-time',
  31:'https://www.addtwodigital.com/add-two-blog/2022/5/4/rule-31-line-charts-shouldnt-have-too-many-lines',
  32:'https://www.addtwodigital.com/add-two-blog/2022/6/10/rule-32-every-line-should-be-a-different-colour',
  33:'https://www.addtwodigital.com/add-two-blog/2022/7/11/rule-33-each-line-should-contain-as-much-data-as-possible',
  34:'https://www.addtwodigital.com/add-two-blog/2022/10/1/rule-34-always-start-a-line-chart-y-axis-at-zero',
  35:'https://www.addtwodigital.com/add-two-blog/2023/1/5/rule-35-add-data-markers-to-your-lines',
  36:'https://www.addtwodigital.com/add-two-blog/2023/1/5/rule-36-line-thickness',
  37:'https://www.addtwodigital.com/add-two-blog/2023/7/7/rule-37-line-charts-should-have-a-key',
  38:'https://www.addtwodigital.com/add-two-blog/2023/8/24/rule-38-no-unnecessary-lines',
  39:'https://www.addtwodigital.com/add-two-blog/2023/9/10/rule-39-label-all-the-datapoints-on-your-x-axis',
  40:'https://www.addtwodigital.com/add-two-blog/2023/9/14/rule-40-no-3d-line-charts',
  41:'https://www.addtwodigital.com/add-two-blog/2024/2/23/rule-41-avoid-area-charts',
}

export const principles:Principle[]=[
  ...editorialRules,
  addTwo(1,'circle','Используй круг для доли в целом.','Замкнутый контур помогает увидеть целое.','Для точного рейтинга сравнивай длины.','Доля одного магазина в сети видна в круге. Рейтинг магазинов удобнее читать по полосам.',['pieValueFormat'],['horizontal-bar','waffle']),
  addTwo(2,'circle','Близкие доли сравнивай на общей шкале.','Малую разницу углов трудно оценить.','Для вывода о сходстве круг уместен.','Для 34, 33 и 33% полосы показывают лидера, круг показывает почти равное деление.',['pieShowNames','showValues'],['horizontal-bar','dot-plot']),
  addTwo(3,'circle','Проверь, различимы ли мелкие секторы и подписи.','Тонкие клинья теряются.','Сохрани полный фиксированный набор, если важна каждая часть. Две части тоже допустимы.','Для девяти сортов с редкими продажами лучше показать девять полос. Не объединяй их без согласования.',['pieLabelPosition'],['horizontal-bar','treemap']),
  addTwo(4,'circle','Проверь единый знаменатель, полноту и отсутствие пересечений.','Круг визуально обещает всё множество.','Допустимы абсолютные количества и подтверждённое округление долей. Укажи базу.','Сумма ответов в опросе с множественным выбором может превысить 100%. Покажи независимые полосы.',['pieValueFormat','showNote'],['horizontal-bar']),
  addTwo(5,'circle','Начинай отсчёт сверху и сохраняй направление.','Знакомая точка отсчёта помогает оценить четверть и половину.','Поворот оправдан осмысленным выравниванием.','При сравнении двух периодов начало первого сектора должно совпадать.',['pieStartAngle']),
  addTwo(6,'circle','Для сравнения расположи секторы по убыванию.','Соседние размеры легче сопоставить.','Сохрани смысловой порядок и одинаковые позиции в серии.','Ответы от полного согласия до несогласия идут в порядке шкалы.',['pieShowNames'],['bar']),
  addTwo(7,'circle','Выделяй сектор цветом, сохраняя общий центр.','Смещение разрывает контур и мешает оценке доли.','Разрыв как метафора потери уместен в иллюстрации с явным числом.','Долю ушедших клиентов подчеркни одним цветом и подпиши процент.',['palette','showValues']),
  addTwo(8,'circle','Используй цвета для различий, которые нужно заметить.','Лишние цвета конкурируют за внимание.','Устойчивые цвета категорий полезны при сравнении нескольких графиков.','Для одной доли рынка выдели её на спокойном фоне. При сравнении партий сохрани знакомые цвета.',['palette','seriesStyles']),
  addTwo(9,'circle','Подпиши секторы рядом с ними.','Поиск похожего цвета в легенде требует лишнего шага.','Общая легенда допустима для тесных панелей с постоянной палитрой.','Для трёх статей бюджета вынеси название и долю наружу, убери дублирующую легенду.',['showValues','pieShowNames','pieLabelPosition','showLegend']),
  addTwo(10,'circle','Для сравнения состава нескольких групп выровняй доли по общей базе.','Глазу сложно прослеживать меняющий положение сектор.','Несколько одинаковых кругов удобны для одной выделенной доли.','Для пяти регионов используй полосу на регион, начиная с интересующей категории.',['palette','showLegend'],['horizontal-normalized-stacked-bar']),
  addTwo(11,'circle','Различай долю от группы и долю от общего итога.','Связанные круги скрывают смену знаменателя.','Вложенность оправдана при изучении самой иерархии.','Расходы отдела и его подотделов покажи деревом с подгруппами.',['pieValueFormat'],['treemap']),
  addTwo(12,'circle','Оставь сектора в одной плоскости.','Наклон увеличивает видимую площадь передних секторов.','Для объёмного референса сохрани цвета и числа, поясни замену проекции.','Две половины должны выглядеть равными независимо от положения.',['pieStartAngle'],['pie']),
  addTwo(13,'circle','Сохраняй свободными границы секторов.','Узор может создать ложное деление.','Тематический знак допустим, если помогает узнать предмет и не закрывает данные.','На диаграмме занятости убери пиктограммы, пересекающие границы профессий.',['pieLabelPosition','pieInnerRadius']),
  addTwo(14,'circle','Разделяй сравнение объёма и состава.','Изменение радиуса усложняет сравнение площадей и долей.','При резком контрасте итогов можно совместить обе задачи с явными подписями.','Для двух рынков разного размера покажи абсолютные суммы с разбивкой по продуктам.',['showValues'],['stacked-bar','marimekko']),
  addTwo(15,'circle','Выбирай кольцо для простого отношения части к целому.','Свободный центр помогает выделить ключевое число.','Для близких значений и точного сравнения выбирай общую шкалу.','Выполнение плана на 72% покажи кольцом с читаемой долей, если остаток известен.',['pieInnerRadius','pieValueFormat'],['horizontal-bar']),
  addTwo(16,'bars','Сравнивай независимые величины длиной от общей базы.','Единая шкала облегчает точное сравнение.','Для траектории, связи или распределения выбери соответствующую форму.','Сопоставь продажи филиалов полосами, их помесячную динамику линиями.',['barOrientation'],['line','scatter','histogram']),
  addTwo(17,'bars','Сверяй число категорий с местом под подписи.','При тесной раскладке исчезает различимость.','В распределении множество столбцов может передавать форму.','Для списка из 30 стран увеличь высоту или предложи панели. Не отбрасывай страны молча.',['canvasHeight','barWidth'],['horizontal-bar','histogram']),
  addTwo(18,'bars','Выбирай один основной цвет для одной меры.','Разные цвета предполагают дополнительный смысл.','Цвет может кодировать группу или выбранный акцент.','В рейтинге отраслей выдели банки, если про них спрашивали.',['color','palette','elementStyles']),
  addTwo(19,'bars','Для рейтинга отсортируй категории по значению.','Положение в списке показывает ранг.','Сохрани календарный, возрастной или иной заданный порядок.','Страны можно упорядочить по выручке. Возрастные группы оставь по возрасту.',['barCategorySort','barCategorySortSeries']),
  addTwo(20,'bars','Оставь ровные промежутки между категориями.','Пробел отделяет независимые группы.','У смежных интервалов гистограммы границы могут соприкасаться.','Сблизь две серии за месяц, месяцы раздели более широким зазором.',['barWidth','barSeriesGap'],['histogram']),
  addTwo(21,'bars','Убери легенду, повторяющую единственную меру.','Читатель уже видит названия категорий.','Для нескольких серий оставь ключ, если нет прямых подписей.','При одной мере «Население» достаточно подписей городов и единицы.',['showLegend','legendPosition']),
  addTwo(22,'bars','Сохраняй прямой край, по которому считывают значение.','Острие и скругление размывают точку отсчёта.','Форма допустима как осмысленная метафора при подписанных значениях.','Для близких результатов выборов используй прямоугольники одинаковой толщины.',['barBorderRadius','barWidth']),
  addTwo(23,'bars','Сравнивай столбцы на плоской шкале.','Перспектива смещает верхнюю грань и скрывает дальние столбцы.','Пространственная сцена полезна при реальной пространственной задаче с отдельной шкалой.','Для этажности зданий сохрани общую линию земли и подпиши высоту.',['barOrientation'],['bar']),
  addTwo(24,'bars','Выбирай ориентацию под длину текста и доступное место.','Горизонтальный текст легче прочитать.','При плотной серии достаточно шкалы и выборочных значений.','Длинные названия ведомств вынеси слева от полос. У короткого списка подпиши значения.',['barOrientation','showValues','valueLabelHideOverlap'],['horizontal-bar']),
  addTwo(25,'bars','Включай ноль в линейную шкалу обычных столбцов.','Длина кодирует величину. Усечение преувеличивает разницу.','Для малых различий используй точки. Диапазон между двумя значениями имеет свою базу.','Для 98 и 99 выбери точки на узкой шкале или столбцы от нуля.',['yAxisMin','yAxisMax','yAxisScaleType'],['dot-plot','dumbbell']),
  addTwo(26,'bars','Сохрани непрерывность шкалы при выбросе.','Разрыв делает длины несопоставимыми.','Отдельный подробный вид допустим при явных границах и сохранении общего вида.','Один крупный регион покажи в общем рейтинге, для остальных предложи увеличенную панель.',['yAxisMin','yAxisMax'],['dot-plot']),
  addTwo(27,'bars','Приглушай сетку и убирай лишние обводки.','Ориентиры должны уступать данным.','Сохрани ноль, важный порог и деления для точного считывания.','Для горизонтальных полос оставь лёгкую вертикальную сетку, порог выдели сильнее.',['gridColor','barBorderWidth','showVerticalGrid','showHorizontalGrid']),
  addTwo(28,'bars','Сначала определи, какие пары сравнивает читатель.','В больших группах трудно следить за одним рядом.','Два соседних столбца удобны для локального сравнения внутри группы.','Для сдвига между двумя датами предложи гантели, для состава отраслей используй накопление.',['barSeriesGap','showLegend'],['dumbbell','slope','stacked-bar']),
  addTwo(29,'lines','Для широкой аудитории начинай с линейной шкалы.','Равные шаги логарифмической шкалы означают равные отношения.','Для положительных значений разных порядков и сравнения кратности объясни логарифм.','При росте 1 → 10 → 100 равные отрезки на логарифмической шкале означают рост в десять раз.',['yAxisScaleType'],['indexed-line']),
  addTwo(30,'lines','Соединяй точки при осмысленном порядке и переходе.','Линия предполагает связь соседей.','Расстояние, глубина или упорядоченная траектория тоже могут задавать путь.','По странам используй точки. Изменения вдоль маршрута можно соединить.',['xAxisStep'],['dot-plot','connected-scatter']),
  addTwo(31,'lines','Разнеси пересекающиеся ряды на панели для чтения каждой траектории.','При частых пересечениях линия теряется.','Общий фон из многих рядов полезен для сравнения одного участника со всеми.','Для восьми регионов предложи панели. При фокусе на Севере оставь остальные приглушёнными.',['seriesStyles','showDirectLabels'],['line','heatmap']),
  addTwo(32,'lines','Назначай цвет по роли ряда.','Множество равных акцентов мешает увидеть главное.','Когда нужно различать все ряды, используй устойчивые разные цвета и подписи.','Выдели выбранную страну, остальные оставь тонкими серыми линиями.',['palette','seriesStyles']),
  addTwo(33,'lines','Сохраняй наблюдения и отделяй общий тренд от шума.','Сглаженная кривая может создать ложные экстремумы.','Для анализа отдельных скачков нужна полная детализация.','Для дневных продаж добавь подписанную скользящую среднюю рядом с исходным рядом.',['seriesStyles','showNote'],['moving-average-line','line']),
  addTwo(34,'lines','Подбирай диапазон оси под величину и смысл изменения.','Чрезмерный диапазон скрывает динамику, узкий преувеличивает её.','Если важна доля от максимума или абсолютный масштаб, покажи соответствующие границы.','Для температуры 20–22 °C допустима подробная шкала с видимыми делениями.',['yAxisMin','yAxisMax']),
  addTwo(35,'lines','Оставляй маркеры для различимых наблюдений.','Плотные точки сливаются в полосу.','Выбранное событие можно отметить даже на длинном ряду.','Для пяти годовых замеров видны все точки, для ежедневных достаточно выделенного пика.',['seriesStyles','elementStyles']),
  addTwo(36,'lines','Соотнеси толщину линии с плотностью рядов.','Чрезмерная толщина скрывает пересечения, тонкая линия теряется.','Среднее или выбранный ряд можно усилить.','Для сравнения с отраслью сделай среднее заметнее фоновых рядов.',['seriesStyles']),
  addTwo(37,'lines','Подпиши линии у концов, если хватает места.','Прямая подпись связывает имя с рядом.','При тесных концах разведи подписи или оставь компактную легенду.','Для трёх разошедшихся линий поставь названия справа и убери повторяющий ключ.',['showDirectLabels','showLegend','directLabelGap']),
  addTwo(38,'lines','Сохраняй ориентиры, помогающие читать данные.','Равнозначные сетка и линии конкурируют.','Сохрани значимый порог и неопределённость, при необходимости раздели интервалы по панелям.','Для оценки с доверительными границами покажи коридор вокруг линии и ослабь сетку.',['gridColor','gridWidth'],['confidence-line']),
  addTwo(39,'lines','Прореживай подписи дат с регулярным шагом.','Подписи каждой точки могут сливаться.','При достаточном месте сохрани все даты. В тесном виде проверь границы периода.','На длинном ряду подпиши десятилетия и последний год, если рядом хватает места.',['xAxisStep','xAxisLabelRotate']),
  addTwo(40,'lines','Разделяй наборы линий в плоских координатах.','Глубина скрывает пересечения и меняет видимый наклон.','Объёмная интерактивная поверхность оправдана при самостоятельном третьем измерении.','Кривые доходности по датам сравни в панелях с одинаковыми шкалами.',['seriesStyles'],['line','heatmap']),
  addTwo(41,'areas','Заливай объём от нуля или части проверенного итога.','Площадь подчёркивает массу, но внутренние слои имеют меняющуюся базу.','Для точного сравнения отдельных рядов лучше линии. Для изменения долей подходит нормирование.','Объём выработки покажи с накоплением, состав в процентах нормируй, динамику одного источника вынеси на линию.',['yAxisMin','palette','seriesStyles'],['line','stacked-area','normalized-stacked-area']),
]
