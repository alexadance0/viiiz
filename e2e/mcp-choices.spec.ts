import { test, expect } from '@playwright/test'
import { choiceHtml } from '../src/mcp/choices'
import { analyzeData } from '../src/mcp/analysis'
import { currencyData } from '../src/mcp/currencyData.fixture'
import { tableInput } from '../src/mcp/roles'

for (const custom of [false,true]) test('currency choice '+(custom?'free text':'panels'), async ({page})=>{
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
  await expect(page.getByText(/лидер периода/)).toBeVisible()
  await expect(page.locator('canvas:visible')).toHaveCount(4)
  const plot=page.locator('canvas').nth(1)
  await page.setViewportSize({width:custom?320:600,height:720})
  await expect(page.getByRole('heading')).toHaveText('Варианты визуализации')
  expect(await page.evaluate(()=>document.body.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({path:'test-results/choice-'+custom+'.png',fullPage:true})
  if(custom){
    await page.getByText('Свой вариант').click()
    await page.getByRole('textbox').fill('Сравни иену и фунт')
  }else{
    await page.getByText(/Евро ·/).click()
    const initial=await plot.screenshot()
    await page.getByRole('combobox').selectOption('composition')
    expect((await plot.screenshot()).equals(initial)).toBe(false)
    await page.emulateMedia({colorScheme:'dark'})
    await page.screenshot({path:'test-results/choice-dark.png'})
  }
  await page.getByRole('button').click()
  await expect(page).toHaveTitle(custom?/Сравни иену и фунт/:/№2.*Отдельные панели/)
  await expect(page.getByRole('status')).toContainText('передан')
})
