import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import './ChartGallerySection.css'

type PreviewKind = 'bar' | 'line' | 'area' | 'scatter' | 'lollipop' | 'heatmap' | 'bubble' | 'slope' | 'boxplot'
type Preview = { id: string; title: string; note: string; kind: PreviewKind; color: string; image?: string }

const rows: Preview[][] = [
  [
    { title: 'Столбчатый', note: 'Сравнение категорий', kind: 'bar', color: '#18aeda', id: '01' },
    { title: 'Линейный', note: 'Динамика во времени', kind: 'line', color: '#1677a6', id: '02' },
    { title: 'Рыночная капитализация ASML и Novo Nordisk', note: 'Линейный · 2024–2026', kind: 'line', color: '#4568e1', id: '16', image: '/chart-gallery/16.png' },
    { title: 'ИИ и закон Мура', note: 'Точечный · логарифмическая шкала', kind: 'scatter', color: '#e033ab', id: '03', image: '/chart-gallery/03.png' },
    { title: 'Сакура в Киото стала зацветать раньше', note: 'Точки + среднее · 812–2025', kind: 'scatter', color: '#b83765', id: '18', image: '/chart-gallery/18.png' },
    { title: 'Пуффендуй по характеру, Гриффиндор по выбору', note: 'Санкей · опрос фанатов Гарри Поттера', kind: 'area', color: '#9b6a17', id: '19', image: '/chart-gallery/19.png' },
    { title: 'Гонка моделей ИИ', note: 'Соединённая диаграмма рассеивания', kind: 'scatter', color: '#146b59', id: '17', image: '/chart-gallery/17.png' },
    { title: 'Lollipop', note: 'Компактное сравнение', kind: 'lollipop', color: '#4568e1', id: '04' },
    { title: 'Тепловая карта', note: 'Плотность значений', kind: 'heatmap', color: '#e4a52c', id: '05' },
  ],
  [
    { title: 'Областной', note: 'Изменение объёма', kind: 'area', color: '#e033ab', id: '06' },
    { title: 'Пузырьковый', note: 'Три измерения', kind: 'bubble', color: '#18aeda', id: '07' },
    { title: 'Slope chart', note: 'Изменение между точками', kind: 'slope', color: '#4568e1', id: '08' },
    { title: 'Box plot', note: 'Распределение данных', kind: 'boxplot', color: '#e4a52c', id: '09' },
    { title: 'География выручки ASML', note: 'По ключевым рынкам · 2015–2025', kind: 'area', color: '#8e109e', id: '10', image: '/chart-gallery/10.png' },
  ],
  [
    { title: 'Bubble chart', note: 'Масштаб и положение', kind: 'bubble', color: '#e4a52c', id: '11' },
    { title: 'Диапазоны', note: 'Минимум и максимум', kind: 'area', color: '#18aeda', id: '12' },
    { title: 'Beeswarm', note: 'Каждое наблюдение', kind: 'scatter', color: '#4568e1', id: '13' },
    { title: 'Ступенчатый', note: 'Дискретные изменения', kind: 'line', color: '#e033ab', id: '14' },
    { title: 'Горизонтальный', note: 'Длинные подписи', kind: 'lollipop', color: '#1677a6', id: '15' },
  ],
]

export const galleryPreviews = rows.flat()

export function ChartGallerySection() {
  return (
    <section className="chart-gallery-section" id="chart-types" aria-label="Примеры графиков">
      <div className="chart-gallery-copy">
        <h2 id="chart-gallery-title">
          <span className="chart-gallery-title-line">Найдется график</span><br/>
          <span className="chart-gallery-title-line">для любой истории</span>
        </h2>
        <Link className="site-button dark chart-gallery-cta" to="/editor">Создай свой график</Link>
      </div>
      <div className="chart-gallery-rows">
        {rows.map((items, rowIndex) => (
          <div className={`chart-marquee ${rowIndex === 1 ? 'is-reverse' : ''}`} key={rowIndex}>
            <div className="chart-marquee-track" style={{ '--gallery-duration': `${32 + rowIndex * 4}s` } as CSSProperties}>
              {[0, 1].map((copy) => (
                <div className="chart-marquee-group" aria-hidden={copy === 1} inert={copy === 1} key={copy}>
                  {items.map((item) => <ChartPreview {...item} key={`${copy}-${item.title}`} />)}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

    </section>
  )
}

export function ChartPreview({ title, kind, color, image, onOpen }: Preview & { onOpen?: (chart: { title: string; image: string }) => void }) {
  const art = image
    ? <img src={image} alt="" loading="lazy" decoding="async"/>
    : <ChartArt kind={kind}/>
  const className = `chart-gallery-art${image ? ' is-photo' : ''}`
  const label = `Открыть график «${title}» в полном размере`
  return (
    <figure className="chart-gallery-card" style={{ '--chart-color': color } as CSSProperties}>
      {image && onOpen && <button type="button" className={className} aria-label={label} aria-haspopup="dialog" onClick={() => onOpen({ title, image })}>{art}</button>}
      {image && !onOpen && <a className={className} href={image} target="_blank" rel="noopener noreferrer" aria-label={label}>{art}</a>}
      {!image && <div className={className}>{art}</div>}
    </figure>
  )
}

function ChartArt({ kind }: { kind: PreviewKind }) {
  if (kind === 'bar') return <svg viewBox="0 0 240 130"><g className="grid"><path d="M18 25H228M18 65H228M18 105H228"/></g><g className="fill"><rect x="35" y="69" width="24" height="36"/><rect x="72" y="43" width="24" height="62"/><rect x="109" y="57" width="24" height="48"/><rect x="146" y="24" width="24" height="81"/><rect x="183" y="48" width="24" height="57"/></g></svg>
  if (kind === 'line') return <svg viewBox="0 0 240 130"><g className="grid"><path d="M18 25H228M18 65H228M18 105H228"/></g><path className="stroke" d="M20 98 53 73 87 80 121 42 155 55 190 22 224 35"/><g className="fill dots"><circle cx="20" cy="98" r="4"/><circle cx="53" cy="73" r="4"/><circle cx="87" cy="80" r="4"/><circle cx="121" cy="42" r="4"/><circle cx="155" cy="55" r="4"/><circle cx="190" cy="22" r="4"/><circle cx="224" cy="35" r="4"/></g></svg>
  if (kind === 'area') return <svg viewBox="0 0 240 130"><g className="grid"><path d="M18 25H228M18 65H228M18 105H228"/></g><path className="area" d="M18 102 52 82 86 88 120 48 154 61 190 29 224 42V106H18Z"/><path className="stroke" d="M18 102 52 82 86 88 120 48 154 61 190 29 224 42"/></svg>
  if (kind === 'scatter') return <svg viewBox="0 0 240 130"><g className="grid"><path d="M18 25H228M18 65H228M18 105H228"/></g><g className="fill"><circle cx="38" cy="94" r="5"/><circle cx="63" cy="76" r="4"/><circle cx="86" cy="85" r="6"/><circle cx="112" cy="59" r="5"/><circle cx="139" cy="66" r="4"/><circle cx="165" cy="39" r="6"/><circle cx="192" cy="44" r="4"/><circle cx="215" cy="25" r="5"/></g><path className="trend" d="M30 101 219 20"/></svg>
  if (kind === 'lollipop') return <svg viewBox="0 0 240 130"><g className="grid"><path d="M18 25H228M18 65H228M18 105H228"/></g><g className="lollipop"><path d="M43 105V72M82 105V47M121 105V64M160 105V30M199 105V52"/><circle cx="43" cy="72" r="7"/><circle cx="82" cy="47" r="7"/><circle cx="121" cy="64" r="7"/><circle cx="160" cy="30" r="7"/><circle cx="199" cy="52" r="7"/></g></svg>
  if (kind === 'heatmap') return <svg viewBox="0 0 240 130"><g className="heatmap">{[0,1,2,3,4,5].flatMap((row) => [0,1,2,3,4,5,6,7,8].map((column) => <rect x={18 + column * 23} y={10 + row * 19} width="18" height="14" opacity={0.18 + ((row * 7 + column * 3) % 8) * 0.1} key={`${row}-${column}`}/>))}</g></svg>
  if (kind === 'bubble') return <svg viewBox="0 0 240 130"><g className="grid"><path d="M18 25H228M18 65H228M18 105H228"/></g><g className="bubble"><circle cx="48" cy="88" r="13"/><circle cx="86" cy="61" r="20"/><circle cx="131" cy="78" r="10"/><circle cx="164" cy="40" r="26"/><circle cx="209" cy="57" r="16"/></g></svg>
  if (kind === 'slope') return <svg viewBox="0 0 240 130"><g className="slope"><path d="M35 90 205 29M35 42 205 67M35 72 205 93"/><circle cx="35" cy="90" r="5"/><circle cx="205" cy="29" r="5"/><circle cx="35" cy="42" r="5"/><circle cx="205" cy="67" r="5"/><circle cx="35" cy="72" r="5"/><circle cx="205" cy="93" r="5"/></g></svg>
  return <svg viewBox="0 0 240 130"><g className="grid"><path d="M18 25H228M18 65H228M18 105H228"/></g><g className="boxplot"><path d="M35 63H205M58 52V74M182 52V74"/><rect x="88" y="42" width="62" height="42"/><path d="M118 42V84"/></g></svg>
}
