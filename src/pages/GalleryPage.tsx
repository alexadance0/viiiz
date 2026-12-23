import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Maximize2, X } from 'lucide-react'
import { ChartPreview, galleryPreviews } from '../components/ChartGallerySection'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import '../site.css'

import { examples } from '../mcp/library/catalog'
import './gallery.css'

function EditorLink({ id, title }: { id: string; title: string }) {
  return (
    <a className="example-editor" href={'/editor?example=' + id} aria-label={'Открыть в редакторе «' + title + '»'}>
      Открыть в редакторе <ArrowUpRight size={16} />
    </a>
  )
}

export function GalleryPage() {
  const [chart, setChart] = useState<{ title: string; image: string; id?: string } | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => dialog.current?.close()
  useLayoutEffect(() => {
    if (chart) dialog.current?.showModal()
  }, [chart])

  return (
    <div className="gallery-page" id="top">
      <SiteHeader />
      <main className="site-list-main">
        <header className="site-list-heading">
          <h1>Галерея</h1>
          <p>Выберите пример и откройте копию со всеми данными и настройками.</p>
        </header>
        <section className="example-grid" aria-label="Редактируемые примеры">
          {examples.map(({ id, title }) => {
            const image = '/examples/' + id + '.png'
            return (
              <article className="example-card" key={id}>
                <button
                  className="example-art"
                  aria-label={'Увеличить «' + title + '»'}
                  aria-haspopup="dialog"
                  onClick={() => setChart({ id, title, image })}
                >
                  <img src={image} alt={title} loading="lazy" />
                  <Maximize2 size={17} />
                </button>
                <footer>
                  <EditorLink id={id} title={title} />
                </footer>
              </article>
            )
          })}
        </section>
        <h2 className="example-archive">Другие работы для просмотра</h2>
        <section className="gallery-grid" aria-label="Примеры работ">
          {galleryPreviews.map((preview) => (
            <ChartPreview {...preview} onOpen={setChart} key={preview.id} />
          ))}
        </section>
      </main>
      <SiteFooter />
      <dialog
        ref={dialog}
        className="gallery-image-dialog"
        aria-label={chart?.title}
        onClose={() => setChart(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) close()
        }}
      >
        {chart && (
          <div className={'gallery-image-content' + (chart.id ? ' example-detail' : '')}>
            <button type="button" className="gallery-image-close" aria-label="Закрыть график" onClick={close}>
              <X size={22} />
            </button>
            <img src={chart.image} alt={chart.title} />
            {chart.id && (
              <footer>
                <EditorLink id={chart.id} title={chart.title} />
              </footer>
            )}
          </div>
        )}
      </dialog>
    </div>
  )
}
