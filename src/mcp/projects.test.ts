import { expect, it, vi } from 'vitest'
import { get, put } from '@vercel/blob'
import { getEditorLink, inspectChart, saveChart, showChart } from './projects'
import { issueVersionTicket, redeemVersion, statePath, unpack, day } from './storedVersion'
import { snapshotPath } from './snapshot'
import { parseProject } from '../features/projects/project'
import { currencyData } from './currencyData.fixture'

vi.mock('./render', () => ({ renderChart: async (file: string) => ({ file, image: 'cG5n', overview: 'dGlueQ==' }) }))

vi.mock('@vercel/blob', () => ({
  put: vi.fn(), head: vi.fn(async () => ({ etag: "original" })), get: vi.fn(), BlobNotFoundError: class extends Error {}, BlobPreconditionFailedError: class extends Error {},
}))

function mockStore() {
  vi.clearAllMocks()
  const files=new Map<string,string>()
  vi.mocked(put).mockImplementation(async (key,body,options) => {
    if(options.allowOverwrite===false && files.has(key)) throw Error('Already exists')
    files.set(key,String(body))
    return { } as Awaited<ReturnType<typeof put>>
  })
  vi.mocked(get).mockImplementation(async key => files.has(key) ? ({
    statusCode:200,stream:new Response(files.get(key)).body!,blob:{uploadedAt:new Date(),etag:'W/"representation"'},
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
  const [path,body,options]=vi.mocked(put).mock.calls[0]
  expect(path).not.toContain(projectId)
  expect(options).toMatchObject({access:'private',ttlDays:7})
  expect(JSON.parse(String(body))).not.toHaveProperty('openKey')
  expect(JSON.stringify(created)).not.toContain(JSON.parse(String(body)).packedFile)
  expect(put).toHaveBeenCalledTimes(1)
  expect(await showChart('store',projectId)).toMatchObject({isError:true})
  const base={projectId,revision:1}
  const updated=await saveChart('store',{ ...base, changes:{ title:'Изменено',cells:[{row:26,column:'Евро',value:17}],
    settings:{seriesStyles:{Евро:{color:'#cc3311'}}} } })
  expect(vi.mocked(put).mock.calls[1][0]).toBe(path)
  expect(vi.mocked(put).mock.calls[1][2]).toMatchObject({ifMatch:'original',ttlDays:7})
  expect(await saveChart('store',{...base,changes:{title:'stale'}})).toMatchObject({isError:true,content:[{text:expect.stringContaining('Current revision: 2')}]})
  expect(await saveChart('store',{projectId,revision:2,changes:{cells:[{row:1,column:'Евро',value:'bad'}]}})).toMatchObject({isError:true})
  const third=await saveChart('store',{projectId,revision:2,changes:{title:'Итог'}})
  for(const [index,result] of [created,updated,third].entries()){
    expect(result).not.toHaveProperty('_meta')
    expect(result).toMatchObject({structuredContent:{projectId,revision:index+1,iteration:index+1,remaining:2-index}})
    expect(result.content.slice(1)).toMatchObject([{type:'image',data:'dGlueQ=='},{type:'image',data:'cG5n'}])
    expect(result.content[0]).toMatchObject({text:expect.stringContaining(index===2?'budget exhausted':index?'preceding PNG':'First glance')})
  }
  expect(await saveChart('store',{projectId,revision:3,changes:{title:'extra'}})).toMatchObject({isError:true})
  expect(await showChart('store',projectId,2)).toMatchObject({isError:true})
  expect(put).toHaveBeenCalledTimes(3)
  const reviewed=unpack(JSON.parse(files.get(path)!).packedFile)
  const suggestions=['Сравнить евро и доллар в 2024 году','Показать разрыв в долях','Разделить валюты на две панели']
  const card=await showChart('store',projectId,3,suggestions)
  expect(card).toMatchObject({_meta:{viiiz:{suggestions}}})
  if(!('_meta' in card)) throw Error('Missing final card')
  const {blob,openKey}=card._meta.viiiz
  expect(openKey).toMatch(/^[a-f0-9]{128}$/)
  expect(put).toHaveBeenCalledTimes(4)
  expect(JSON.stringify(card.content)).not.toContain(openKey)
  expect(card.content).toHaveLength(1)
  expect(Buffer.from(blob,'base64')).toEqual(reviewed)
  const project=parseProject(Buffer.from(blob,'base64').toString())
  expect(project.config).toMatchObject({title:'Итог',numberSuffix:'%',seriesStyles:{Евро:{color:'#cc3311',lineWidth:3}}})
  expect(project.table.rows).toHaveLength(26)
  expect(project.table.rows[25]).toMatchObject({Год:new Date(2024,0,1),Евро:17,Доллар:63.2})
  expect(await showChart('store',projectId,3)).toMatchObject({isError:true})
  expect(await saveChart('store',{projectId,revision:3,changes:{title:'Другая задача'}})).toMatchObject({structuredContent:{projectId,revision:4,iteration:1}})
  expect(await showChart('store',projectId)).toEqual({...card,content:expect.any(Array)})
  const ticket=await issueVersionTicket('store',openKey!)
  expect(put).toHaveBeenCalledTimes(5)
  const next=await showChart('store',projectId,4)
  expect(next).not.toHaveProperty("_meta.viiiz.suggestions")
  expect(next).toMatchObject({structuredContent:{filename:card.structuredContent.filename,projectId,revision:4}})
  expect(put).toHaveBeenCalledTimes(7)
  expect(await redeemVersion('store',ticket!)).toEqual(reviewed)
  const old=await issueVersionTicket('store',openKey!)
  expect(await redeemVersion('store',old!)).toEqual(reviewed)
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

it('opens a new published version once with a single write, rejecting edits, expiry and races',async()=>{
  const files=mockStore()
  const created=await saveChart('store',input)
  if(!('structuredContent' in created) || !('remaining' in created.structuredContent)) throw Error('Missing draft')
  const {projectId}=created.structuredContent
  const card=await showChart('store',projectId,1)
  if(!('_meta' in card)) throw Error('Missing card')
  const {openKey,blob}=card._meta.viiiz
  const link=await getEditorLink('store',projectId,'https://preview.example')
  if(!('structuredContent' in link)) throw Error('Missing link')
  const ticket=link.structuredContent.url.split('#viiiz=')[1]
  expect(ticket).toMatch(/^[a-f0-9]{236}$/)
  expect(ticket).not.toContain(openKey)
  expect(ticket).not.toContain(projectId)
  expect(await redeemVersion('store',ticket.slice(0,-1)+(ticket.endsWith('a')?'b':'a'))).toBeNull()
  const expired=await issueVersionTicket('store',openKey!)
  vi.spyOn(Date,'now').mockReturnValueOnce(Date.now()+610000)
  expect(await redeemVersion('store',expired!)).toBeNull()
  vi.restoreAllMocks()
  expect(put).toHaveBeenCalledTimes(2)
  const results=await Promise.all([redeemVersion('store',ticket),redeemVersion('store',ticket)])
  expect(results.filter(Boolean)).toEqual([Buffer.from(blob,'base64')])
  expect(files.size).toBe(2)
  expect(vi.mocked(put).mock.calls[2][2]).toMatchObject({allowOverwrite:false,ttlDays:1})
  expect(await redeemVersion('store',ticket)).toBeNull()
})

it('publishes an existing split draft, edits it inline and preserves its original card',async()=>{
  const files=mockStore(), id='legacy', openKey='b'.repeat(64), snapshot=snapshotPath(openKey)
  files.set(snapshot,'original bytes')
  files.set(statePath(id),JSON.stringify({input,revision:1,filename:'chart-aa.viiiz',expires:Date.now()+day,
    openKey,snapshot,review:{iteration:1}}))
  const card=await showChart('store',id,1)
  expect(card).toMatchObject({_meta:{viiiz:{openKey,blob:Buffer.from('original bytes').toString('base64')}}})
  await saveChart('store',{projectId:id,revision:1,changes:{title:'Новая версия'}})
  expect(await showChart('store',id)).toEqual({...card,content:expect.any(Array)})
  expect(await showChart('store',id,2)).toMatchObject({_meta:{viiiz:{openKey:expect.stringMatching(/^[a-f0-9]{128}$/)}}})
  expect(files.get(snapshot)).toBe('original bytes')
  expect(put).toHaveBeenCalledTimes(3)
})
