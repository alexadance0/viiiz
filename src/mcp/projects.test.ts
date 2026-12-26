import { expect, it, vi } from 'vitest'
import { get, put } from '@vercel/blob'
import { getEditorLink, inspectChart, saveChart, showChart } from './projects'
import { parseProject } from '../features/projects/project'
import { currencyData } from './currencyData.fixture'

vi.mock('./render', () => ({ renderChart: async (file: string) => ({ file, image: 'cG5n' }) }))

vi.mock('@vercel/blob', () => ({
  put: vi.fn(), head: vi.fn(async () => ({ etag: "original" })), get: vi.fn(), BlobNotFoundError: class extends Error {}, BlobPreconditionFailedError: class extends Error {},
}))

function mockStore() {
  vi.clearAllMocks()
  const files=new Map<string,string>()
  vi.mocked(put).mockImplementation(async (key,body) => {
    files.set(key,String(body))
    return { } as Awaited<ReturnType<typeof put>>
  })
  vi.mocked(get).mockImplementation(async key => files.has(key) ? ({
    statusCode:200,stream:new Response(files.get(key)).body!,blob:{etag:'W/"representation"'},
  } as unknown as NonNullable<Awaited<ReturnType<typeof get>>>) : null)
  return files
}

const input = { title: 'Валюты', kind: 'line' as const, xFormat: 'year' as const, xLabel: 'Год',
  yLabels: ['Доллар', 'Евро', 'Фунт', 'Иена', 'Другие'], ySuffix: '%',
  settings: { seriesStyles: { Евро: { color: '#004488', lineWidth: 3 } } },
  rows: currencyData.map(([x, ...values]) => ({ x, values })) }

it('limits review to three silent renders and finalizes the exact saved revision once', async () => {
  const files=mockStore()
  const created=await saveChart('store',input)
  if (!('structuredContent' in created) || !('remaining' in created.structuredContent)) throw Error('Missing draft')
  const {projectId}=created.structuredContent
  const [path,body,options]=vi.mocked(put).mock.calls[1]
  expect(path).not.toContain(projectId)
  expect(options).toMatchObject({access:'private',ttlDays:7})
  expect(JSON.stringify(created)).not.toContain(JSON.parse(String(body)).openKey)
  expect(await showChart('store',projectId)).toMatchObject({isError:true})
  const base={projectId,revision:1}
  const updated=await saveChart('store',{ ...base, changes:{ title:'Изменено',cells:[{row:26,column:'Евро',value:17}],
    settings:{seriesStyles:{Евро:{color:'#cc3311'}}} } })
  expect(vi.mocked(put).mock.calls[3][0]).toBe(path)
  expect(vi.mocked(put).mock.calls[3][2]).toMatchObject({ifMatch:'original',ttlDays:7})
  expect(await saveChart('store',{...base,changes:{title:'stale'}})).toMatchObject({isError:true,content:[{text:expect.stringContaining('Current revision: 2')}]})
  expect(await saveChart('store',{projectId,revision:2,changes:{cells:[{row:1,column:'Евро',value:'bad'}]}})).toMatchObject({isError:true})
  const third=await saveChart('store',{projectId,revision:2,changes:{title:'Итог'}})
  for(const [index,result] of [created,updated,third].entries()){
    expect(result).not.toHaveProperty('_meta')
    expect(result).toMatchObject({structuredContent:{projectId,revision:index+1,iteration:index+1,remaining:2-index}})
    expect(result.content).toContainEqual({type:'image',mimeType:'image/png',data:'cG5n'})
  }
  expect(await saveChart('store',{projectId,revision:3,changes:{title:'extra'}})).toMatchObject({isError:true})
  expect(await showChart('store',projectId,2)).toMatchObject({isError:true})
  expect(put).toHaveBeenCalledTimes(6)
  const suggestions=['Сравнить евро и доллар в 2024 году','Показать разрыв в долях','Разделить валюты на две панели']
  const card=await showChart('store',projectId,3,suggestions)
  expect(card).toMatchObject({_meta:{viiiz:{suggestions}}})
  if(!('_meta' in card)) throw Error('Missing final card')
  const {blob,openKey}=card._meta.viiiz
  expect(openKey).toMatch(/^[a-f0-9]{64}$/)
  expect(JSON.stringify(card.content)).not.toContain(openKey)
  expect(card.content).toHaveLength(1)
  expect(Buffer.from(blob,'base64').toString()).toBe(files.get(vi.mocked(put).mock.calls[4][0]))
  const project=parseProject(Buffer.from(blob,'base64').toString())
  expect(project.config).toMatchObject({title:'Итог',numberSuffix:'%',seriesStyles:{Евро:{color:'#cc3311',lineWidth:3}}})
  expect(project.table.rows).toHaveLength(26)
  expect(project.table.rows[25]).toMatchObject({Год:new Date(2024,0,1),Евро:17,Доллар:63.2})
  expect(await showChart('store',projectId,3)).toMatchObject({isError:true})
  expect(await saveChart('store',{projectId,revision:3,changes:{title:'Другая задача'}})).toMatchObject({structuredContent:{projectId,revision:4,iteration:1}})
  expect(await showChart('store',projectId)).toEqual({...card,content:expect.any(Array)})
  const next=await showChart('store',projectId,4)
  expect(next).not.toHaveProperty("_meta.viiiz.suggestions")
  expect(next).toMatchObject({structuredContent:{filename:card.structuredContent.filename,projectId,revision:4}})
  const state=await inspectChart('store',projectId,false)
  expect(state.content[0]).toMatchObject({text:expect.stringContaining('"revision":4')})
  expect(JSON.stringify(state)).not.toContain(openKey)
  vi.spyOn(Date,'now').mockReturnValueOnce(Date.now()+8*86400000)
  expect(await saveChart('store',{projectId,revision:4,changes:{title:'expired'}})).toMatchObject({isError:true})
  vi.restoreAllMocks()
})

it('issues fresh tickets for the latest snapshot without editing or exposing the draft', async () => {
  vi.clearAllMocks()
  const draft = { expires: Date.now() + 86400000, revision: 3, snapshot: 'snapshots/' + 'a'.repeat(64) + '.viiiz' }
  const id = 'private-edit-key'
  const origin = 'https://preview.example'
  vi.mocked(get).mockImplementation(async p => ({
    statusCode: 200, stream: new Response(p === draft.snapshot ? 'chart' : JSON.stringify(draft)).body!,
    blob: { uploadedAt: new Date() },
  } as unknown as NonNullable<Awaited<ReturnType<typeof get>>>))
  const first = await getEditorLink('store', id, origin)
  const next = await getEditorLink('store', id, origin)
  expect(first).toMatchObject({ structuredContent: { revision: 3, expiresInSeconds: 600, singleUse: true,
    url: expect.stringMatching(/^https:\/\/preview\.example\/editor#viiiz=[a-f0-9]{64}$/) } })
  expect(first.content).not.toEqual(next.content)
  expect(JSON.stringify(first)).not.toContain(id)
  expect(JSON.stringify(first)).not.toContain(draft.snapshot)
  expect(put).toHaveBeenCalledTimes(2)
  for (const [path, body] of vi.mocked(put).mock.calls) {
    expect(path).toMatch(/^tickets\//)
    expect(body).toBe(draft.snapshot)
  }
  draft.expires = 0
  expect(await getEditorLink('store', id, origin)).toMatchObject({ isError: true })
  expect(put).toHaveBeenCalledTimes(2)
})
