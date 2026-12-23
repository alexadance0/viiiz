import { test, expect } from '@playwright/test'
import { choiceHtml } from '../src/mcp/choices'
import { analyzeData } from '../src/mcp/analysis'
import { currencyData } from '../src/mcp/currencyData.fixture'
import { tableInput } from '../src/mcp/roles'

for (const custom of [false,true]) test('currency choice '+(custom?'free text':'panels'), async ({page})=>{
  const table=tableInput.parse({columns:['Год','Доллар США','Евро','Фунт','Иена','Другие'].map(name=>({name})),rows:currencyData})
  const data=analyzeData({table,unit:'%'})
  await page.setContent(choiceHtml)
  await page.evaluate(structuredContent=>{
    window.addEventListener('message',e=>{
      if(e.data.method==='ui/message'){
        document.title=e.data.params.content[0].text
        window.postMessage({jsonrpc:'2.0',id:e.data.id,result:{}},'*')
      }
    })
    window.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:{structuredContent}},'*')
  },data)
  await expect(page.getByText(/Лидер за весь/)).toBeVisible()
  if(custom){
    await page.getByText('Свой вариант').click()
    await page.getByRole('textbox').fill('Сравни иену и фунт')
  }else{
    await page.getByText(/Евро ·/).click()
    await page.getByRole('combobox').selectOption('composition')
  }
  await page.getByRole('button').click()
  await expect(page).toHaveTitle(custom?/Сравни иену и фунт/:/№2.*Отдельные панели/)
  await expect(page.getByRole('status')).toContainText('передан')
})
