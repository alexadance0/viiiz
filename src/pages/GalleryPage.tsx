import { useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { ChartPreview, galleryPreviews } from '../components/ChartGallerySection'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import '../site.css'

export function GalleryPage() {
  const [chart, setChart] = useState<{ title: string; image: string } | null>(null)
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
          <p>Графики, сделанные в Виииз</p>
        </header>
        <section className="gallery-grid" aria-label="Примеры работ">
          {galleryPreviews.map((preview) => <ChartPreview {...preview} onOpen={setChart} key={preview.id}/>)}
        </section>
      </main>
      <SiteFooter />
      <dialog ref={dialog} className="gallery-image-dialog" aria-label={chart?.title} onClose={() => setChart(null)} onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}>
        {chart && <div className="gallery-image-content">
          <button type="button" className="gallery-image-close" aria-label="Закрыть график" onClick={close}><X size={22}/></button>
          <img src={chart.image} alt={chart.title}/>
        </div>}
      </dialog>
    </div>
  )
}
