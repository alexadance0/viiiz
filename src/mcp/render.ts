import type { DraftPeriod } from './editorial'
import type { Quality } from './quality'
import type { ChartInput } from './chart'
import { parseProject } from '../features/projects/project'

// Serve only packaged, first-party resources. Never navigate to URLs from the chart.
export async function renderChart(file: string, prepare?: { arrange: boolean; period?: DraftPeriod; callouts?: ChartInput['callouts']; image: boolean }, offset=0) {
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
    const draw = async (data: string) => {
      await page.evaluate(async source => {
        const path = '/chart.js'
        const { mount } = await import(path)
        const host = document.getElementById('chart') as HTMLElement & { dispose?: () => void }
        host.dispose?.()
        host.setAttribute('aria-busy','true')
        host.dispose = mount(host, new TextEncoder().encode(source), () => host.setAttribute('aria-busy','error'), true)
      }, data)
      await page.waitForSelector('#chart[aria-busy="false"]')
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      })
    }
    if (prepare?.arrange) {
      await draw(file)
      file = await page.evaluate(({period,lines}) => {
        const host = document.getElementById('chart') as HTMLElement & { arrange(p: DraftPeriod, lines: (number|undefined)[][]): string }
        return host.arrange(period,lines)
      }, {period:prepare.period,lines:(prepare.callouts ?? []).map(n=>n.arrows?.map(l=>l.fromLine ?? n.fromLine) ?? [n.fromLine])})
      if (!prepare.image) return { file }
    }
    try {
      await draw(file)
      const quality = await page.evaluate(start => {
        const host = document.getElementById('chart') as HTMLElement & { quality(start:number): Quality }
        return host.quality(start)
      },offset).catch(() => undefined)
      const image=(await page.screenshot({type:'png',timeout:5000})).toString('base64')
      const plot=quality?.geometry.plot
      if(quality && plot) {
        // Measure the settled pixels, including canvas paths between sparse marks.
        quality.geometry.ink=await page.evaluate(async ({image,plot,width,height,background})=>{
          const img=new Image()
          img.src='data:image/png;base64,'+image
          await img.decode()
          const canvas=document.createElement('canvas')
          canvas.width=img.width
          canvas.height=img.height
          const ctx=canvas.getContext('2d',{willReadFrequently:true})!
          ctx.fillStyle=background || '#fff'
          ctx.fillRect(0,0,1,1)
          const bg=ctx.getImageData(0,0,1,1).data
          ctx.drawImage(img,0,0)
          const pixels=ctx.getImageData(0,0,img.width,img.height).data
          const x=(i:number)=>Math.round((plot.left+(plot.right-plot.left)*i/28)*img.width/width)
          const y=(j:number)=>Math.round((plot.top+(plot.bottom-plot.top)*j/14)*img.height/height)
          return Array.from({length:14},(_,j)=>Array.from({length:28},(_,i)=>{
            for(let r=y(j);r<y(j+1);r++) for(let c=x(i);c<x(i+1);c++){
              const k=4*(r*img.width+c)
              if(Math.max(...[0,1,2].map(n=>Math.abs(pixels[k+n]-bg[n])))>48)return '#'
            }
            return ' '
          }).join(''))
        },{image,plot,width,height,background:config.canvasBackground}).catch(()=>undefined)
      }
      return {file,quality,image}
    } catch (error) {
      if (!prepare) throw error
      return { file }
    }
  } finally {
    await browser.close()
  }
}
