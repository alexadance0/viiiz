import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { BrandLogo } from './components/BrandLogo'
import { HomeIntro } from './components/HomeIntro'

const EditorApp = lazy(() => import('./App'))
const HomePage = lazy(() => import('./pages/HomePage').then(({ HomePage }) => ({ default: HomePage })))
const GalleryPage = lazy(() => import('./pages/GalleryPage').then(({ GalleryPage }) => ({ default: GalleryPage })))
const ProjectsPage = lazy(() => import('./pages/ProjectsPage').then(({ ProjectsPage }) => ({ default: ProjectsPage })))
const SupportPage = lazy(() => import('./pages/SupportPage').then(({ SupportPage }) => ({ default: SupportPage })))
const McpPage = lazy(() => import('./pages/McpPage'))
const BlogPage = lazy(() => import('./pages/BlogPage').then(({ BlogPage }) => ({ default: BlogPage })))
const BlogArticlePage = lazy(() => import('./pages/BlogArticlePage').then(({ BlogArticlePage }) => ({ default: BlogArticlePage })))
const enteredThroughHome = window.location.pathname === '/'
let homeIntroStarted = false

const RouteFallback = () => (
  <div className="route-loading" role="status" aria-busy="true" aria-label="Загрузка страницы">
    <BrandLogo decorative variant="mark" />
  </div>
)

function HomeRoute() {
  const [showIntro, setShowIntro] = useState(() => enteredThroughHome && !homeIntroStarted && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [wordmark, setWordmark] = useState<HTMLHeadingElement | null>(null)
  const finishIntro = useCallback(() => setShowIntro(false), [])
  useEffect(() => {
    if (showIntro) homeIntroStarted = true
  }, [showIntro])

  return <>
    {showIntro && <HomeIntro wordmark={wordmark} onComplete={finishIntro} />}
    <Suspense fallback={showIntro ? null : <RouteFallback />}>
      <HomePage showIntro={showIntro} wordmarkRef={showIntro ? setWordmark : undefined} />
    </Suspense>
  </>
}

export default function Site() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route path="/gallery" element={<Suspense fallback={<RouteFallback/>}><GalleryPage /></Suspense>} />
        <Route path="/projects" element={<Suspense fallback={<RouteFallback/>}><ProjectsPage /></Suspense>} />
        <Route path="/support" element={<Suspense fallback={<RouteFallback/>}><SupportPage /></Suspense>} />
        <Route path="/mcp" element={<Suspense fallback={<RouteFallback/>}><McpPage /></Suspense>} />
        <Route path="/blog" element={<Suspense fallback={<RouteFallback/>}><BlogPage /></Suspense>} />
        <Route path="/blog/:slug" element={<Suspense fallback={<RouteFallback/>}><BlogArticlePage /></Suspense>} />
        <Route path="/editor" element={<Suspense fallback={<RouteFallback/>}><EditorApp /></Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
