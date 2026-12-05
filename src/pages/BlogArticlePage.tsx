import { useLayoutEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { blogUpdates, type UpdateFigure } from './blogUpdates'
import { chartGuideDate, formatBlogDate } from './blogDate'
import '../site.css'
import './blogUpdates.css'

function BackToArticles() {
  return <nav className="article-navigation" aria-label="Навигация по блогу">
    <Link className="article-back" to="/blog"><ArrowLeft size={16} aria-hidden="true"/>Все статьи</Link>
  </nav>
}

function BlogFigure({ figure, eager = false }: { figure: UpdateFigure; eager?: boolean }) {
  return <figure className="update-figure">
    {figure.video
      ? <video src={figure.video} poster={figure.src} controls playsInline preload="none" aria-label={figure.alt}/>
      : <img src={figure.src} alt={figure.alt} loading={eager ? 'eager' : 'lazy'}/>}
    <figcaption>{figure.caption}</figcaption>
  </figure>
}

export function BlogArticlePage() {
  const { slug } = useParams()
  const update = blogUpdates.find((post) => post.slug === slug)
  useLayoutEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0)
  }, [slug])

  if (update || slug !== 'kak-vybrat-grafik') return (
    <div className="blog-page" id="top">
      <SiteHeader />
      <main className="article-main">
        <BackToArticles/>
        {update ? <article className="article-body">
          <header>
            <div className="blog-card-meta"><span>{update.category}</span><time dateTime={update.dateTime}>{formatBlogDate(update.dateTime)}</time></div>
            <h1>{update.title}</h1>
            <p className="article-lead">{update.lead}</p>
          </header>
          <BlogFigure figure={update.cover} eager/>
          {update.sections.map((section) => <section key={section.title}>
            <h2>{section.title}</h2>
            {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.figure && <BlogFigure figure={section.figure}/>}
          </section>)}
        </article> : <article className="article-body">
          <h1>Статья не найдена</h1>
          <p className="article-lead">Откройте блог, чтобы выбрать другую публикацию.</p>
        </article>}
      </main>
      <SiteFooter />
    </div>
  )

  return (
    <div className="blog-page" id="top">
      <SiteHeader />
      <main className="article-main">
        <BackToArticles/>
        <article className="article-body">
          <header>
            <div className="blog-card-meta"><span>Разбор</span><time dateTime={chartGuideDate}>{formatBlogDate(chartGuideDate)}</time></div>
            <h1>Как выбрать график и не исказить данные</h1>
            <p className="article-lead">Хорошая диаграмма не украшает цифры, а помогает увидеть их структуру. Для этого сначала нужно определить задачу, а уже потом выбирать форму.</p>
          </header>

          <div className="article-figure" aria-hidden="true">
            <svg viewBox="0 0 760 260"><path className="blog-fill-b" d="M0 228C124 218 216 238 300 254C356 176 433 128 523 128C616 128 684 180 760 184V260H0Z"/><path className="blog-fill-a" d="M0 232C128 228 218 255 282 260C299 167 326 51 409 51C512 51 520 214 643 214C685 214 727 199 760 178V260H0Z"/></svg>
          </div>

          <section>
            <h2>Начните с вопроса</h2>
            <p>До выбора типа графика сформулируйте, что именно читатель должен понять. Сравнить значения между категориями, увидеть изменение во времени, найти связь между показателями или оценить распределение — это разные задачи, и для каждой подходит своя форма.</p>
            <p>Если вопрос звучит как «кто больше», обычно достаточно столбцов. Если важно «как менялось», подойдёт линия. Для поиска связи используйте точечную диаграмму, а для структуры целого — составные столбцы или treemap.</p>
          </section>

          <aside><strong>Простое правило</strong><p>Один график должен отвечать на один главный вопрос. Всё, что не помогает ответу, можно убрать.</p></aside>

          <section>
            <h2>Проверьте масштаб и порядок</h2>
            <p>Столбцы лучше начинать от нуля: иначе небольшая разница выглядит драматической. Категории стоит сортировать по значению, если исходный порядок не несёт смысла. Для временных рядов, наоборот, хронологию нужно сохранять.</p>
            <p>Цвет используйте для выделения, а не для декора. Один акцент помогает найти главное; множество насыщенных цветов заставляет читателя заново разгадывать легенду.</p>
          </section>

          <section>
            <h2>Уберите лишнее</h2>
            <p>Проверьте заголовок, подписи, сетку и легенду. Если элемент повторяет уже понятную информацию, он создаёт шум. Финальная диаграмма должна оставаться ясной без устного объяснения автора.</p>
          </section>
        </article>
      </main>
      <SiteFooter />
    </div>
  )
}
