import type { DraftPeriod } from './editorial'
import type { PanelNotes, previewAnalysis } from './previewAnalysis'
import type { ChartInput } from './chart'
import { parseProject } from '../features/projects/project'

type Host=HTMLElement & ReturnType<typeof previewAnalysis>

// Serve only packaged, first-party resources. Never navigate to URLs from the chart.
export async function renderChart(file: string, prepare?: { arrange: boolean; period?: DraftPeriod; callouts?: ChartInput['callouts']; image: boolean; panelNotes?:PanelNotes }, offset=0) {
  const { config } = parseProject(file)
  const width = config.canvasWidth ?? 1000, height = config.canvasHeight ?? 563
  if (width > 4096 || height > 4096 || width < 100 || height < 100) throw Error('Unsupported viewport')
  const { chromium } = await import('playwright-core')
  const binary = process.env.VERCEL ? (await import('@sparticuz/chromium')).default : undefined
  const browser = await chromium.launch(binary ? { executablePath: await binary.executablePath(), args: binary.args } : {})
  try {
    const page = await browser.newPage({ timezoneId: 'UTC', viewport: { width, height }, deviceScaleFactor: Math.min(1, 1500/Math.max(width,height)), serviceWorkers: 'block' })
    page.setDefaultTimeout(12000)
    const origin = 'https://preview.invalid'
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', headers: {
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src data:; connect-src 'self'",
      }, body: '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/chart.css"><body style="margin:0;overflow:hidden"><div id="chart" aria-busy="true"></div>' })
      if (/^\/chart\.(css|js)$/.test(url.pathname)) return route.fulfill({ path: 'dist/mcp-preview' + url.pathname })
      if (/^\/fonts\/[a-z0-9_.-]+\.(woff2|otf)$/i.test(url.pathname)) return route.fulfill({ path: 'public' + url.pathname })
      return route.abort()
    })
    await page.goto(origin)
    if (prepare) {
      file = await page.evaluate(async data => {
        const path = '/chart.js'
        const { balanceTitle } = await import(path)
        return balanceTitle(data)
      }, file)
      if (!prepare.image && !prepare.arrange) return { file }
    }
    const draw = async (data: string,preparing=false,panelNotes?:PanelNotes) => {
      await page.evaluate(async ({source,panelNotes,preparing}) => {
        const path = '/chart.js'
        const { mount } = await import(path)
        const host = document.getElementById('chart') as HTMLElement & { dispose?: () => void }
        host.dispose?.()
        host.setAttribute('aria-busy','true')
        host.dispose = mount(host, new TextEncoder().encode(source), () => host.setAttribute('aria-busy','error'), true, undefined, panelNotes,preparing)
      }, {source:data,panelNotes,preparing})
      await page.waitForSelector('#chart[aria-busy="false"]')
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      })
    }
    if (prepare?.arrange) {
      await draw(file,true,prepare.panelNotes)
      // Exclude provisional text boxes from the occupied pixels, keep their DOM measurements.
      const image=(await page.screenshot({type:'png',timeout:5000,style:'[data-annotation-id]{visibility:hidden!important}'})).toString('base64')
      file=await page.evaluate(({image,period,notes})=>
        (document.getElementById('chart') as Host).arrange(image,period,notes),
        {image,period:prepare.period,notes:prepare.callouts})
      if (!prepare.image) return { file }
    }
    try {
      await draw(file)
      const image=(await page.screenshot({type:'png',timeout:5000})).toString('base64')
      const quality=await page.evaluate(({offset,image})=>
        (document.getElementById('chart') as Host).quality(offset,image),{offset,image}).catch(()=>undefined)
      // Downsample the exact frame, without reflowing the plot or rendering it twice.
      const overview=await page.evaluate(async data=>{
        const source=new Image()
        source.src='data:image/png;base64,'+data
        await source.decode()
        const scale=440/Math.max(source.naturalWidth,source.naturalHeight)
        if(scale>=1) return
        const thumb=document.createElement('canvas')
        thumb.width=Math.round(source.naturalWidth*scale)
        thumb.height=Math.round(source.naturalHeight*scale)
        const ctx=thumb.getContext('2d')!
        ctx.imageSmoothingQuality='high'
        ctx.drawImage(source,0,0,thumb.width,thumb.height)
        return thumb.toDataURL('image/png').split(',')[1]
      },image).catch(()=>undefined)
      return {file,quality,image,overview}
    } catch (error) {
      if (!prepare) throw error
      return { file }
    }
  } finally {
    await browser.close()
  }
}
