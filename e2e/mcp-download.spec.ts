import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { downloadHtml } from '../src/mcp/download'
import { createChartFile } from '../src/mcp/chart'
import { chartExample } from '../src/mcp/chartTypes'

test.beforeAll(() => { execFileSync(process.execPath, ['scripts/build-mcp-preview.mjs']) })

test('widget verifies and downloads the original project without reserializing', async ({ page }) => {
  const title = 'Май <июнь> & «июль»'
  const original = Buffer.from(createChartFile({ ...chartExample('bubble'), title }))
  const file = { suggestions:['Сравнить группы по размеру','Показать только наблюдения с X < 10','Подписать крайние точки'], openKey: 'b'.repeat(128), revision: 1, filename: 'chart-abc.viiiz', title, blob: original.toString('base64'), sha256: createHash('sha256').update(original).digest('hex') }
  await page.setViewportSize({ width: 650, height: 660 })
  await page.route('**/mcp-preview/*', route => route.fulfill({ path: 'dist/mcp-preview/' + route.request().url().split('/').pop() }))
  await page.route('**/widget', route => route.fulfill({ contentType: 'text/html', body: downloadHtml }))
  await page.goto('/widget')
  const deliver = (viiiz: typeof file) => page.evaluate(data => window.postMessage({
    jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { _meta: { viiiz: data } },
  }, '*'), viiiz)
  const button = page.getByRole('button', { name: 'Скачать .viiiz' })
  await deliver({ ...file, sha256: '0'.repeat(64) })
  await expect(page.getByRole('status')).toContainText('Не удалось проверить')
  await expect(button).toBeDisabled()
  await deliver(file)
  await expect(page.getByRole('img', { name: title })).toHaveAttribute('aria-busy', 'false')
  await expect(page.locator('.chart-canvas svg').first()).toBeVisible()
  await expect(page.locator('#preview')).toContainText(title)
  await page.locator('body').screenshot({ path: 'test-results/widget.png' })
  await page.setViewportSize({ width: 320, height: 640 })
  await expect.poll(() => page.evaluate(() => document.body.scrollWidth)).toBe(320)
  await page.locator('body').screenshot({ path: 'test-results/mobile.png' })
  const idea=page.getByRole('button',{name:'Подписать крайние точки'})
  await expect(page.locator('#ideas button')).toHaveText(file.suggestions)
  await expect(idea).toBeVisible()
  await page.evaluate(()=>window.addEventListener('message',e=>{
    if(e.data?.method==='ui/message' && e.data.params.content[0].text.includes('Подписать крайние точки'))
      window.postMessage({jsonrpc:'2.0',id:e.data.id,result:{}},'*')
  }))
  await idea.click()
  await expect(page.getByRole('status')).toContainText('Запрос передан')
  await expect(idea).toHaveCount(0)
  const ticket = 'c'.repeat(236)
  await page.route('**/api/snapshot?issue', async route => {
    expect(route.request().headers().authorization).toBe('Bearer ' + file.openKey)
    await route.fulfill({ contentType: 'text/plain', body: ticket })
  })
  await page.context().route('**/api/snapshot', async route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().headers().authorization).toBe('Bearer ' + ticket)
    await route.fulfill({ contentType: 'application/json', body: original })
  })
  const [editor] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Открыть в Виииз' }).click()])
  await expect(editor.locator('.chart-canvas-shell')).toHaveAttribute('data-render-status', 'settled', { timeout: 15000 })
  await expect(editor.locator('.chart-canvas-shell')).toContainText(title)
  await expect(editor).toHaveURL(/\/editor$/)
  await editor.reload()
  await expect(editor.locator('.chart-canvas-shell')).toContainText(title)
  await editor.close()
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  expect(download.suggestedFilename()).toBe(file.filename)
  expect((await readFile(await download.path())).equals(original)).toBe(true)
  await deliver({...file,revision:2,suggestions:[]})
  await expect(page.getByRole('status')).toContainText('Версия 2')
  await expect(page.locator('#ideas button')).toHaveCount(0)
})

test('card renders every editor type', async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 640, height: 700 })
  await page.route('**/mcp-preview/*', route => route.fulfill({ path: 'dist/mcp-preview/' + route.request().url().split('/').pop() }))
  await page.route('**/widget', route => route.fulfill({ contentType: 'text/html', body: downloadHtml }))
  await page.goto('/widget')
  const { chartRegistry } = await import('../src/core/chartRegistry')
  for (const { id } of chartRegistry) {
    const input = chartExample(id)
    const bytes = Buffer.from(createChartFile(input))
    const data = { filename: 'chart-abc.viiiz', title: input.title, revision: 2, blob: bytes.toString('base64'), sha256: createHash('sha256').update(bytes).digest('hex') }
    await page.evaluate(viiiz => window.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { _meta: { viiiz } } }, '*'), data)
    await expect(page.locator('#preview'), id).toHaveAttribute('aria-label', input.title)
    await expect(page.locator('.chart-canvas-shell'), id).toHaveAttribute('data-chart-kind', id)
    await expect(page.locator('#preview'), id).toHaveAttribute('aria-busy', 'false')
    await expect(page.getByRole('status')).toContainText('Версия 2')
  }
})

test('expired card links report a recovery path and clear the fragment', async ({ page }) => {
  await page.route('**/api/snapshot', route => route.fulfill({ status: 404 }))
  await page.goto('/editor#viiiz=' + 'a'.repeat(64))
  await expect(page.getByRole('alert')).toContainText('Ссылка одноразовая', { timeout: 15000 })
  await expect(page).toHaveURL(/\/editor$/)
})

test('automatic currency timeline and sparse annual observations in the editor canvas', async ({ page }) => {
  const { currencyData } = await import('../src/mcp/currencyData.fixture')
  await page.setViewportSize({ width: 730, height: 750 })
  await page.route('**/mcp-preview/*', route => route.fulfill({ path: 'dist/mcp-preview/' + route.request().url().split('/').pop() }))
  await page.route('**/widget', route => route.fulfill({ contentType: 'text/html', body: downloadHtml }))
  await page.goto('/widget')
  for (const sparse of [false, true]) {
    const title = sparse ? 'Доллар США и евро' : 'Валютная структура международных банковских обязательств, 1999–2024'
    const bytes = Buffer.from(createChartFile({ title, kind: 'line', xLabel: 'Год', source: 'БМР, расчёты ФРС США', ySuffix: '%',
      yLabels: ['Доллар США', 'Евро', 'Фунт стерлингов', 'Японская иена', 'Другие валюты'].slice(0, sparse ? 2 : 5),
      rows: currencyData.filter(([year]) => !sparse || [1999,2000,2001,2010,2024].includes(year))
        .map(([x,...values]) => ({ x, values: values.slice(0, sparse ? 2 : 5) })) }))
    const data = { filename: 'chart-abc.viiiz', title, revision: 1, blob: bytes.toString('base64'), sha256: createHash('sha256').update(bytes).digest('hex') }
    await page.evaluate(viiiz => window.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { _meta: { viiiz } } }, '*'), data)
    const preview = page.getByRole('img', { name: title })
    await expect(preview).toHaveAttribute('aria-busy', 'false')
    await expect(preview).toContainText('Доллар США')
    await expect(preview).toContainText('%')
    await preview.screenshot({ path: 'test-results/' + (sparse ? 'sparse' : 'currency') + '.png' })
  }
})

test('MCP saves balanced title breaks and renders the updated normalized area', async () => {
  const { renderChart } = await import('../src/mcp/render')
  const title = 'Во всех регионах пик инвестиций пришёлся на 2021 год'
  const input = { ...chartExample('normalized-stacked-area'), title }
  const base = createChartFile(input)
  expect(JSON.parse(base).config.title).toBe(title)
  const { file, image, overview } = await renderChart(base, { arrange: false, image: true })
  const size=(data:string)=>[16,20].map(offset=>Buffer.from(data,'base64').readUInt32BE(offset))
  const [w,h]=size(image!)
  expect(size(overview!)).toEqual([w,h].map(v=>Math.round(v*440/Math.max(w,h))))
  const project = JSON.parse(file)
  expect(project.name).toBe(title)
  const lines = project.config.title.split('\n')
  expect(lines).toHaveLength(2)
  expect(lines.join(' ')).toBe(title)
  expect(lines[1].length).toBeGreaterThan(12)
  expect(image).toMatch(/^iVBOR/)
  const manual = createChartFile({ ...input, title: 'Во всех регионах\nпик инвестиций пришёлся на 2021 год' })
  expect((await renderChart(manual, { arrange: false, image: false })).file).toBe(manual)
})

test('MCP renders a shared two-peak note and a dated background band', async () => {
  const { renderChart } = await import('../src/mcp/render')
  const base = createChartFile({
    title: 'Два пика', kind: 'line', xFormat: 'year', xLabel: 'Год', yLabel: 'Спрос',
    rows: [1,70,2,1,2,60,1].map((y,i)=>({x:2016+i,y})),
    callouts: [{type:'text', text:'Первый и второй пики', highlights:[{text:'второй',bold:true,color:'#123456'}],
      arrows:[{side:'left',curve:.35,to:{row:2}},{side:'right',curve:-.35,to:{row:6}}]}],
  })
  const {file,image} = await renderChart(base, {arrange:true, image:true, period:{from:'2016',to:'2018',opacity:.25}})
  const {annotations,decorations} = JSON.parse(file).config
  expect(image).toMatch(/^iVBOR/)
  expect(annotations[0].name).toBeUndefined()
  expect(annotations[0].html).toContain('#123456')
  expect(decorations[0]).toMatchObject({type:'area',opacity:.25,fitToPlot:true})
  expect(decorations[0].width).toBeGreaterThan(100)
  for(const arrow of decorations.slice(1)) {
    expect(arrow).toMatchObject({type:'curved-line',startAnchor:{annotationId:annotations[0].id},endArrow:true})
  }
  expect(decorations[1].endAnchor).not.toEqual(decorations[2].endAnchor)
})

test('MCP fits a shared note to rendered text and saves perpendicular handles at both peaks', async () => {
  const { renderChart } = await import('../src/mcp/render')
  const callouts = [{
    type:'text' as const, text:'Первая волна интереса\nВторая', x:35, y:22, widthPercent:42,
    highlights:[{text:'Вторая',bold:true,color:'#aa4499'}],
    arrows:[{side:'left' as const,fromLine:1,to:{row:2}},{side:'right' as const,fromLine:2,to:{row:6}}],
  }]
  const base=createChartFile({
    title:'Пики',kind:'line',xLabel:'Год',yLabel:'Спрос',xFormat:'year',
    rows:[1,36,5,9,10,20,90].map((y,i)=>({x:2016+i,y})),callouts,
  })
  const {file,image,quality}=await renderChart(base,{arrange:true,callouts,image:true})
  expect(quality?.leaders).toBe(2)
  expect(quality?.counts.gap).toBeUndefined()
  expect(quality?.counts.arrowText).toBeUndefined()
  const {annotations:[note],decorations:[left,right]}=JSON.parse(file).config
  expect(image).toMatch(/^iVBOR/)
  expect(note.width).toBeLessThan(300)
  expect(note.x).toBeCloseTo(350)
  expect(left.startAnchor.position.y).toBeCloseTo(.25,1)
  expect(right.startAnchor.position.y).toBeCloseTo(.75,1)
  expect(right.startAnchor.position.x).toBeLessThan(.6)
  expect(left.controlPoints.first.x).toBeLessThan(0)
  expect(right.controlPoints.first.x).toBeGreaterThan(0)
  for(const arrow of [left,right]) {
    expect(arrow.controlPoints.first.y).toBe(0)
    expect(arrow.controlPoints.second.x).toBe(0)
    expect(arrow.controlPoints.second.y).toBeLessThan(0)
  }
})

test('quality reports actual label collisions, crossing arrows and faint areas on the final render', async () => {
  const { renderChart } = await import('../src/mcp/render')
  const base=createChartFile({
    kind:'line',title:'Проверка',xLabel:'Год',yLabel:'Цена',xFormat:'year',
    rows:[1,3,2].map((y,i)=>({x:2020+i,y})),
    callouts:[
      {type:'area',x:10,y:15,x2:45,y2:90,color:'#eeeeee',opacity:.02},
      {type:'text',x:35,y:40,text:'Текст первый'},
      {type:'text',x:36,y:40,text:'Текст второй',color:'#efefef'},
      {type:'arrow',x:20,y:25,x2:70,y2:75},
      {type:'arrow',x:20,y:72,x2:70,y2:25},
    ]
  })
  const {quality,image}=await renderChart(base)
  expect(image).toBeTruthy()
  expect(quality?.counts).toMatchObject({faint:1,arrows:1,contrast:1})
  expect(quality?.issues.some(i=>i.code==='overlap' && i.items.every(s=>s.includes('Текст')))).toBe(true)
  expect(quality?.counts.arrowText).toBeGreaterThan(0)
})

test('automatic leaders align over a peak and below a trough', async () => {
  const {renderChart}=await import('../src/mcp/render')
  const callouts=[{type:'text' as const,text:'Локальный пик',to:{row:2}},
    {type:'text' as const,text:'Локальный спад',to:{row:4}}]
  const file=createChartFile({
    title:'Проверка направления',kind:'line',xLabel:'Год',yLabel:'Спрос',xFormat:'year',
    rows:[35,65,50,30,55].map((y,i)=>({x:2020+i,y})),callouts,
    settings:{yAxisMin:0,yAxisMax:100,canvasHeight:800},
  })
  const rendered=await renderChart(file,{arrange:true,callouts,image:true})
  const [peak,trough]=JSON.parse(rendered.file).config.decorations
  expect(peak).toMatchObject({type:'arrow',startAnchor:{side:'bottom'}})
  expect(trough).toMatchObject({type:'arrow',startAnchor:{side:'top'}})
  expect(rendered.quality?.leaders).toBe(2)
  expect(rendered.quality?.counts.arrowLine).toBeUndefined()
  expect(rendered.quality?.counts.arrowText).toBeUndefined()
})

test('editorial drafts render a gap, verified event, isolated peak and signed bars',async({},info)=>{
  const {createDraft}=await import('../src/mcp/chart')
  const {renderChart}=await import('../src/mcp/render')
  const {writeFile}=await import('node:fs/promises')
  const trend={kind:'line' as const,title:'Посещаемость парка',xLabel:'Год',yLabel:'Число посетителей',
    rows:[10,12,13,72,14,12,10,9,13].map((y,i)=>({x:2016+i,y}))}
  const drafts={
    peak:createDraft({...trend,callouts:[{type:'text',text:'В 2019 году посетителей стало больше',to:{row:4}}]}),
    gap:createDraft({...trend,period:{mode:'gap',from:'2018',to:'2021',label:'Нет данных за 2019 и 2020 годы'},rows:trend.rows.map(r=>r.x===2019||r.x===2020?{...r,y:null}:r)}),
    event:createDraft({...trend,period:{mode:'line',from:'2021',to:'2021',label:'Смена методики'}}),
    signs:createDraft({kind:'bar',title:'Изменение баланса',xLabel:'Филиал',yLabel:'Баланс',
      settings:{showZeroLine:true},emphasis:{mode:"bins",thresholds:[0],colors:["#C55324","#0072A8"]},
      rows:[-12,-6,3,7,9].map((y,i)=>({x:'ABCDE'[i],y}))}),
  }
  for(const [name,d] of Object.entries(drafts)){
    const {file,image,quality}=await renderChart(d.file,{arrange:!!(d.period||d.callouts),period:d.period,callouts:d.callouts,image:true})
    expect(quality?.geometry.ink).toHaveLength(14)
    expect(quality?.geometry.marks.length).toBeGreaterThan(0)
    expect(quality?.geometry.text.length).toBeGreaterThan(0)
    await writeFile(info.outputPath(name+'.png'),Buffer.from(image!,'base64'))
    const c=JSON.parse(file).config
    if(name==='signs') expect(c.showZeroLine).toBe(true)
    else if(name==='peak') expect(c.decorations[0].endAnchor).toBeDefined()
    else expect(c.decorations[0].type).toBe(name==='gap'?'area':'vertical-line')
  }
})

test('composition measures local free space and saves separate panel leaders',async({},info)=>{
  const {renderChart}=await import('../src/mcp/render')
  const panels=['Север','Запад','Центр','Восток'].map((title,i)=>({
    title,kind:'line' as const,roles:{x:'Год',y:[title]},
    callouts:i===2?[]:[{type:'text' as const,text:['Пик спроса','Спад','','Рост спроса'][i],fontSize:15,to:{row:i===1?4:3}}],
  }))
  const file=createChartFile({
    title:'Как менялся спрос в регионах',kind:'line',xLabel:'Год',yLabels:panels.map(p=>p.title),xFormat:'year',
    rows:[[15,55,18,23],[16,52,15,24],[70,55,25,62],[31,14,30,40],[29,40,44,37],[33,57,38,33]].map((values,i)=>({x:2018+i,values})),
    settings:{canvasWidth:1160,canvasHeight:920},
    composition:{columns:2,sharedValueScale:true,panels},
  })
  const rendered=await renderChart(file,{arrange:true,panelNotes:panels.map(p=>p.callouts),image:true})
  const {writeFile}=await import('node:fs/promises')
  await writeFile(info.outputPath('panels.png'),Buffer.from(rendered.image!,'base64'))
  const reports=rendered.quality!.panels!
  expect(reports).toHaveLength(4)
  const saved=JSON.parse(rendered.file).config.multiples.panels
  for(const [i,p] of reports.entries()){
    expect(p.index).toBe(i+1)
    expect(p.title).toBe(panels[i].title)
    expect(p.geometry.free?.length).toBeGreaterThan(0)
    expect(p.geometry.ink).toHaveLength(14)
    expect(p.geometry.marks.length).toBeGreaterThanOrEqual(6)
    expect(p.leaders).toBe(i===2?0:1)
    if(i===2)continue
    expect(p.counts.clipped).toBeUndefined()
    expect(p.counts.arrowText).toBeUndefined()
    const c=saved[i].config
    expect(c.annotationLayout).toBeDefined()
    expect(c.annotations[0].name).toBeUndefined()
    expect(c.annotations[0].x+c.annotations[0].width).toBeLessThanOrEqual(p.geometry.width)
    expect(c.annotations[0].y).toBeLessThan(p.geometry.height)
  }
})

test('automatic note uses a preferred blank zone above short bars',async()=>{
  const {renderChart}=await import('../src/mcp/render')
  const callouts=[{type:'text' as const,zone:'top-right' as const,text:'К концу года продажи снизились'}]
  const file=createChartFile({title:'Динамика продаж',kind:'bar',xLabel:'Месяц',yLabel:'Продажи',
    rows:[100,95,90,85,80,40,25,20].map((y,i)=>({x:String(i+1),y})),callouts})
  const result=await renderChart(file,{arrange:true,callouts,image:true})
  const note=JSON.parse(result.file).config.annotations[0]
  const geometry=result.quality!.geometry
  expect(note.x).toBeGreaterThan(geometry.width*.62)
  expect(note.y).toBeLessThan(geometry.height*.42)
  expect(result.quality!.leaders).toBe(0)
})

test('editorial review measures phrase contrast against its own fill without changing the draft',async()=>{
  const {renderChart}=await import('../src/mcp/render')
  const base=createChartFile({
    title:'Север обогнал Юг',kind:'line',xLabel:'Год',yLabels:['Север','Юг'],
    rows:[{x:2020,values:[1,3]},{x:2021,values:[6,5]}],colors:['#006B73','#AD4708'],
    titleHighlights:[{text:'Север',paletteIndex:1},{text:'Юг',paletteIndex:2}],
    settings:{subtitle:'На 100 жителей',note:'Оценка'},
    subtitleHighlights:[{text:'100',color:'#FFFFFF',backgroundColor:'#006B73'}],
    noteHighlights:[{text:'Оценка',color:'#EEEEEE'}],
  })
  const {quality}=await renderChart(base)
  expect(quality?.counts.contrast).toBe(1)
  expect(quality?.issues.find(issue=>issue.code==='contrast')?.items).toEqual(['note Оценка'])
})
