import { useState, type CSSProperties, type ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { blogUpdates } from './blogUpdates'
import { chartGuideDate, formatBlogDate } from './blogDate'
import { BlogVisual, type VisualKind } from './BlogVisual'
import '../site.css'

type BlogPost = { slug: string; category: string; dateTime: string; title: string; visual: VisualKind; accentColor: string; coverImage?: string; coverAlt?: string; published?: boolean }

const coverStorageKey = 'viiiz-blog-covers'
const posts: BlogPost[] = [
  { slug: 'kak-vybrat-grafik', published: true, category: 'Разбор', dateTime: chartGuideDate, title: 'Как выбрать график и не исказить данные', visual: 'wave', accentColor: '#db5a5a' },
  { slug: 'slozhnaya-diagramma', category: 'Практика', dateTime: '2026-09-18', title: 'Пять способов сделать сложную диаграмму понятнее', visual: 'rings', accentColor: '#1677a6' },
  { slug: 'grafiki-v-otchetah', category: 'Цифра дня', dateTime: '2026-09-16', title: 'Каждый третий отчёт читают только по графикам', visual: 'blocks', accentColor: '#36a476' },
  { slug: 'vliyanie-tsveta', category: 'Исследование', dateTime: '2026-09-15', title: 'Почему цвет влияет на выводы сильнее, чем кажется', visual: 'bars', accentColor: '#1677a6' },
  { slug: 'srednee-znachenie', category: 'Разбор', dateTime: '2026-09-11', title: 'Когда среднее значение ничего не объясняет', visual: 'dots', accentColor: '#1677a6' },
  { slug: 'visualnaya-ierarhiya', category: 'Цифра дня', dateTime: '2026-09-09', title: 'Визуальная иерархия сокращает время чтения вдвое', visual: 'stacked', accentColor: '#e4a52c' },
  { slug: 'novye-teplovye-karty', category: 'Новости', dateTime: '2026-09-04', title: 'В Виииз появились новые настройки тепловых карт', visual: 'line', accentColor: '#1677a6' },
  { slug: 'podgotovka-dannyh', category: 'Практика', dateTime: '2026-08-31', title: 'Как подготовить данные перед построением графика', visual: 'columns', accentColor: '#db5a5a' },
]

const storedCovers = () => {
  try { return JSON.parse(localStorage.getItem(coverStorageKey) ?? '{}') as Record<string, string> }
  catch { return {} }
}

export function BlogPage() {
  const [searchParams] = useSearchParams()
  const editing = searchParams.get('edit') === '1'
  const [covers, setCovers] = useState(storedCovers)
  const uploadCover = (slug: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file?.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      setCovers((current) => {
        const next = { ...current, [slug]: reader.result as string }
        try { localStorage.setItem(coverStorageKey, JSON.stringify(next)) } catch { /* Preview still works if browser storage is full. */ }
        return next
      })
    }
    reader.readAsDataURL(file)
  }
  return (
    <div className="blog-page" id="top">
      <SiteHeader />
      <main className="site-list-main">
        <header className="site-list-heading"><h1>Блог</h1><p>Главное не забыть про этот раздел...</p></header>
        <section className="blog-grid" aria-label="Публикации">
          {[
            ...blogUpdates.map((update): BlogPost => ({
              slug: update.slug, title: update.title, dateTime: update.dateTime,
              category: update.category, visual: update.visual, accentColor: update.accentColor, published: true,
            })),
            ...posts,
          ].sort((a, b) => b.dateTime.localeCompare(a.dateTime)).map((post) => {
            const coverImage = covers[post.slug] ?? post.coverImage
            const style = { '--article-accent': post.accentColor } as CSSProperties
            const card = <article className="blog-card" style={style}>
            <div className="blog-card-meta"><span>{post.category}</span><time dateTime={post.dateTime}>{formatBlogDate(post.dateTime)}</time></div>
            <h2>{post.title}</h2>
            <div className="blog-card-visual">{coverImage ? <img src={coverImage} alt={post.coverAlt ?? ''}/> : <BlogVisual kind={post.visual}/>}</div>
            {editing && <label className="blog-cover-upload">Загрузить обложку<input type="file" accept="image/*" onChange={(event) => uploadCover(post.slug, event)}/></label>}
            </article>
            return post.published && !editing
              ? <Link className="blog-card-link" to={`/blog/${post.slug}`} aria-label={`Читать: ${post.title}`} key={post.slug}>{card}</Link>
              : <div className="blog-card-static" key={post.slug}>{card}</div>
          })}
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
