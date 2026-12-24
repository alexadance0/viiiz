import { test, expect } from '@playwright/test'
import { pickTypes } from '../src/mcp/typePicker'
import { choiceHtml } from '../src/mcp/choices'
import { analyzeData } from '../src/mcp/analysis'
import { currencyData } from '../src/mcp/currencyData.fixture'
import { tableInput } from '../src/mcp/roles'

for (const custom of [false,true]) test('currency choice '+(custom?'free text':'task'), async ({page})=>{
  const table=tableInput.parse({columns:['Год','Доллар США','Евро','Фунт','Иена','Другие'].map(name=>({name})),rows:currencyData})
  const {preview,...data}=analyzeData({table,unit:'%'})
  await page.setContent(choiceHtml)
  await page.evaluate(({structuredContent,preview})=>{
    window.addEventListener('message',e=>{
      if(e.data.method==='ui/message'){
        document.title=e.data.params.content[0].text
        window.postMessage({jsonrpc:'2.0',id:e.data.id,result:{}},'*')
      }
    })
    window.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:{structuredContent,_meta:{preview}}},'*')
  },{structuredContent:data,preview})
  await expect(page.getByText(/Показать лидерство/)).toBeVisible()
  await expect(page.locator('canvas:visible')).toHaveCount(4)
  const types=page.getByRole('radiogroup',{name:'Тип графика'})
  await expect(types).toHaveCount(0)
  await expect(page.getByText('Отдельные панели')).toHaveCount(0)
  const colors=await page.locator('canvas').evaluateAll(nodes=>nodes.map(node=>{
    const canvas=node as HTMLCanvasElement
    const pixels=canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data
    const result=new Set<string>()
    for(let i=0;i<pixels.length;i+=4){
      const [r,g,b,a]=pixels.subarray(i,i+4)
      if(a===255 && Math.max(r,g,b)-Math.min(r,g,b)>50)result.add([r,g,b].join(','))
    }
    return [...result]
  }))
  const accents=[colors[0][0],colors[2][0]]
  expect(new Set(accents).size).toBe(2)
  expect(colors[1]).toEqual(expect.arrayContaining(accents))
  expect(colors[3]).toEqual(expect.arrayContaining(accents))
  await expect(page.getByText('Рекомендуем')).toHaveCount(1)
  await expect(page.getByText(data.choices[0].reason!)).toBeVisible()
  await expect(page.locator('#items input').first()).toBeChecked()
  await page.setViewportSize({width:custom?320:768,height:720})
  await expect(page.getByRole('heading')).toHaveText('Что хотите показать?')
  expect(await page.evaluate(()=>document.body.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({path:'test-results/choice-'+custom+'.png',fullPage:true})
  if(custom){
    await page.getByText('Свой вариант').click()
    await expect(types).toBeHidden()
    await page.getByRole('textbox').fill('Сравни иену и фунт')
  }else{
    await page.getByText(/снижение · Евро/).click()
    await expect(page.getByRole('button')).toHaveText('Продолжить')
    await page.emulateMedia({colorScheme:'dark'})
    await page.screenshot({path:'test-results/choice-dark.png'})
  }
  await page.getByRole('button').click()
  await expect(page).toHaveTitle(custom?/Сравни иену и фунт/:/№3.*отдельной карточкой/)
  await expect(page.getByRole('status')).toContainText('передан')
})

test('separate chart picker draws four endpoint comparisons and submits just the selected type',async({page})=>{
  const table=tableInput.parse({columns:['Год','А','Б','В','Г'].map(name=>({name})),rows:[[2024,10,26,30,17],[2025,23,19,34,10]]})
  const result=pickTypes({table,task:{intent:'delta',task:'Сравнить продажи за два года'}})
  await page.setContent(choiceHtml)
  await page.evaluate(params=>{
    window.addEventListener('message',e=>{
      if(e.data.method==='ui/message')document.title=e.data.params.content[0].text
    })
    window.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params},'*')
  },result)
  await expect(page.getByRole('heading')).toHaveText('Как показать изменения?')
  await expect(page.getByText('Сравнить продажи за два года')).toBeVisible()
  await expect(page.locator('canvas:visible')).toHaveCount(4)
  const plots=await page.locator('canvas').evaluateAll(nodes=>nodes.map(c=>(c as HTMLCanvasElement).toDataURL()))
  expect(new Set(plots).size).toBe(4)
  await page.getByText('Диаграмма со стрелками').click()
  await page.setViewportSize({width:540,height:450})
  await page.screenshot({path:'test-results/type-picker.png',fullPage:true})
  await page.setViewportSize({width:320,height:680})
  expect(await page.evaluate(()=>document.body.scrollWidth <=window.innerWidth)).toBe(true)
  await page.getByRole('button',{name:'Построить'}).click()
  await expect(page).toHaveTitle(/Тип графика — Диаграмма со стрелками/)
})
