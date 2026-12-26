import { test, expect, type Page } from '@playwright/test'
import { pickTypes } from '../src/mcp/fixtures/typePicker'
import { pickTypes as modelChoices } from '../src/mcp/typePicker'
import { choiceHtml } from '../src/mcp/choices'
import { currencyData } from '../src/mcp/currencyData.fixture'
import { tableInput } from '../src/mcp/roles'

const table=(names:string[],rows:number[][])=>tableInput.parse({columns:names.map(name=>({name})),rows})
async function show(page:Page,input:Parameters<typeof pickTypes>[0]|Parameters<typeof modelChoices>[0]){
  await page.setContent(choiceHtml)
  await page.evaluate(params=>{
    window.addEventListener('message',e=>{
      if(e.data.method==='ui/message'){
        document.title=e.data.params.content[0].text
        window.postMessage({jsonrpc:'2.0',id:e.data.id,result:{}},'*')
      }
    })
    window.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params},'*')
  },'options' in input ? modelChoices(input) : pickTypes(input))
  await expect(page.locator('form')).toBeVisible()
}
const plots=(page:Page)=>page.locator('canvas:visible').evaluateAll(nodes=>nodes.map(c=>(c as HTMLCanvasElement).toDataURL()))
const sample=table(['Год','А','Б','В','Г'],[[2024,10,26,30,17],[2025,23,19,34,10]])

test('one chooser keeps the chart while changing the emphasis',async({page})=>{
  await page.setViewportSize({width:570,height:560})
  await show(page,{table:table(['Год','Доллар США','Евро','Фунт','Иена','Другие'],currencyData),unit:'%'})
  await expect(page.getByRole('heading')).toHaveText('Как визуализировать данные?')
  await expect(page.getByText('Рекомендуем')).toHaveCount(1)
  await expect(page.getByText(/лидирует/)).toHaveCount(0)
  const initial=await plots(page)
  expect(new Set(initial).size).toBe(4)
  await page.locator('body').screenshot({path:'test-results/visualizations.png'})
  await page.getByText('Композиция графиков').click()
  await page.getByText('Продолжить').click()
  await expect(page).toHaveTitle('')
  await expect(page.getByRole('heading')).toHaveText('На чём сделать акцент?')
  await expect(page.locator('#items input').first()).toBeChecked()
  expect((await plots(page))[0]).toBe(initial[1])
  await page.getByText('Назад').click()
  await expect(page.locator('#items input').nth(1)).toBeChecked()
  await page.getByText('Линейный график').click()
  await page.getByText('Продолжить').click()
  const accents=await plots(page)
  expect(accents[0]).toBe(initial[0])
  expect(new Set(accents).size).toBe(accents.length)
  await page.getByText('Снижение в ряду «Евро»').click()
  await page.locator('body').screenshot({path:'test-results/accents.png'})
  await page.getByText('Построить').click()
  await expect(page).toHaveTitle(/Линейный график.*Акцент №2.*Снижение/)
  await expect(page.getByRole('status')).toContainText('передан')
})
test('paired previews, mobile, custom accent',async({page})=>{
  await show(page,{table:sample,goal:'endpoints'})
  expect(new Set(await plots(page)).size).toBe(4)
  await page.getByText('Диаграмма со стрелками').click()
  await page.getByText('Продолжить').click()
  await page.setViewportSize({width:320,height:680})
  await page.emulateMedia({colorScheme:'dark'})
  await page.getByText('Свой вариант').click()
  await page.getByRole('textbox').fill('Выделить Г')
  expect(await page.evaluate(()=>document.body.scrollWidth <=window.innerWidth)).toBe(true)
  await page.getByText('Отправить').click()
  await expect(page).toHaveTitle(/Диаграмма со стрелками.*Выделить Г/)
})
test('normalized previews use shares and allow a neutral chart',async({page})=>{
  await show(page,{table:sample,parts:true,accentFor:'normalized-stacked-bar'})
  await expect(page.getByText('Назад')).toBeHidden()
  const views=await plots(page)
  expect(views.length).toBeGreaterThan(1)
  expect(new Set(views).size).toBe(views.length)
  await page.getByText('Построить').click()
  await expect(page).toHaveTitle(/Нормированные столбцы.*Без дополнительных акцентов/)
})
test('no extra step on a flat series, free text remains available',async({page})=>{
  await show(page,{table:table(['Год','А'],[[2020,3],[2021,3],[2022,3]])})
  await expect(page.getByText('Построить')).toBeVisible()
  await page.getByText('Свой вариант').click()
  await page.getByRole('textbox').fill('Покажи таблицу')
  await page.getByText('Отправить').click()
  await expect(page).toHaveTitle(/Покажи таблицу/)
})

test('research prices with different units use indexed and independent previews',async({page})=>{
  await page.setViewportSize({width:540,height:540})
  await show(page,{table:table(['Год','Нефть','Газ'],[[2021,60,2],[2022,90,8],[2023,70,3],[2024,80,2]]),
    units:{Нефть:'USD/bbl',Газ:'USD/MMBtu'},context:'prices',goal:'trend',sourceMode:'research'})
  await expect(page.getByText('Индексный линейный график')).toBeVisible()
  expect(new Set(await plots(page)).size).toBe(2)
  await page.locator('body').screenshot({path:'test-results/energy.png'})
  await page.getByText('Продолжить').click()
  await expect(page.getByText('Без дополнительных акцентов')).toBeVisible()
})
test('specialized options use the editor renderer',async({page})=>{
  await page.route('**/mcp-preview/*',route=>route.fulfill({path:'dist/mcp-preview/'+route.request().url().split('/').pop(),headers:{'access-control-allow-origin':'*'}}))
  await show(page,{table:table(['Год','Ставка'],[[2021,5],[2022,12],[2023,8],[2024,15]]),context:'steps'})
  await expect(page.locator('.native .chart-canvas-shell').first()).toHaveAttribute('data-render-status','settled')
})

test('model supplies recommendation, native previews and explicit accent order',async({page})=>{
  await page.route('**/mcp-preview/*',route=>route.fulfill({path:'dist/mcp-preview/'+route.request().url().split('/').pop(),headers:{'access-control-allow-origin':'*'}}))
  const roles={x:'Год',y:['А','Б']}
  await show(page,{table:sample,options:[
    {title:'Линии',detail:'Проследить динамику',roles,kind:'line'},
    {title:'Столбцы',detail:'Сравнить по годам',roles,kind:'bar',accents:[
      {title:'Выделить Б',detail:'Б в 2024 году',elements:[{row:1,series:'Б',color:'#006699'}]}
    ]}]})
  const settled=page.locator('.native .chart-canvas-shell[data-render-status=settled]')
  await expect(settled).toHaveCount(2)
  await expect(page.getByText('Рекомендуем')).toHaveCount(1)
  await page.getByText('Столбцы',{exact:true}).click()
  await page.getByText('Продолжить').click()
  await expect(settled).toHaveCount(2)
  await page.getByText('Выделить Б').click()
  await page.getByText('Построить').click()
  await expect(page).toHaveTitle(/вариант №2\. Акцент №1\./)
})

test('dated accents use the same timeline and delegation keeps the chart',async({page},info)=>{
  await page.route('**/mcp-preview/*',route=>route.fulfill({path:'dist/mcp-preview/'+route.request().url().split('/').pop(),headers:{'access-control-allow-origin':'*'}}))
  const data=tableInput.parse({columns:[{name:'Год',type:'year'},{name:'А',type:'number'}],rows:[[2019,10],[2020,2],[2021,5],[2022,11]]})
  await show(page,{table:data,direct:true,options:[{
    title:'Как менялась посещаемость',detail:'Линия показывает динамику',roles:{x:'Год',y:['А']},kind:'line',
    accents:[
      {title:'Период спада',detail:'Выделить два года',period:{mode:'band',from:'2020',to:'2021',color:'#ff6600'}},
      {title:'Начало спада',detail:'Отметить дату',period:{mode:'line',from:'2020',to:'2020',color:'#ff6600'}},
      {title:'Показать минимум',detail:'Выделить точку',elements:[{row:2,color:'#ff6600',showMarker:true,markerSize:14}]}
    ]}]})
  await expect(page.locator('.native:visible .chart-canvas-shell[data-render-status=settled]')).toHaveCount(4)
  await expect(page.locator('.native').nth(1).locator('svg [fill="#ff6600"]')).not.toHaveCount(0)
  await expect(page.locator('.native').nth(2).locator('svg [stroke="#ff6600"]')).not.toHaveCount(0)
  for (const width of [1280,760,400]){
    await page.setViewportSize({width,height:1100})
    const relative=async (index:number,selector:string)=>page.locator('.native').nth(index).evaluate((host,selector)=>{
      const box=host.querySelector(selector)!.getBoundingClientRect(),frame=host.getBoundingClientRect()
      return [(box.left-frame.left)/frame.width,box.width/frame.width]
    },selector)
    // Four equally spaced years. Band spans the middle two, line hits the second.
    // Wait for the thumbnail ResizeObserver to fit the chart after each resize.
    await expect.poll(()=>relative(1,'svg [fill="#ff6600"]')).toEqual([expect.closeTo(.24,1),expect.closeTo(.54,1)])
    await expect.poll(async()=>(await relative(2,'svg [stroke="#ff6600"]'))[0]).toBeCloseTo(.37,1)
    if(width===760) await page.screenshot({path:info.outputPath('accent-options.png'),fullPage:true})
  }
  await page.getByText('Оформить на усмотрение модели').click()
  await page.getByText('Построить').click()
  await expect(page).toHaveTitle(/вариант №1.*самостоятельно выбери акценты/)
})

test('composition thumbnails omit legends and dates on both choice screens',async({page})=>{
  await page.route('**/mcp-preview/*',route=>route.fulfill({path:'dist/mcp-preview/'+route.request().url().split('/').pop(),headers:{'access-control-allow-origin':'*'}}))
  const panels=[['А','Б'],['В','Г']].map((y,i)=>({
    title:'Панель '+i,kind:'stacked-area' as const,roles:{x:'Год',y},
    settings:{showLegend:true,showXAxisLabels:true,showYAxisLabels:true},
  }))
  const option={...panels[0],title:'Две области',detail:'Сравнить состав',
    composition:{columns:2,panels,sharedValueScale:true},
    accents:[{title:'Цвет',detail:'Различить ряды',colors:['#006699','#AA3322']}]}
  await show(page,{table:sample,options:[option,{...option,title:'Общая легенда',composition:{...option.composition,sharedLegend:true}}]})
  const panelsRendered=page.locator('.native .chart-canvas-shell[data-render-status=settled]')
  async function check(){
    await expect(panelsRendered).toHaveCount(4)
    await expect(page.locator('.native svg text:visible')).toHaveCount(0)
    await expect(panelsRendered.first().locator('svg path:visible').first()).toBeVisible()
  }
  await check()
  await page.getByText('Общая легенда',{exact:true}).click()
  await page.getByText('Продолжить').click()
  await expect(page.locator('#summary')).toHaveText('Общая легенда')
  await check()
})
