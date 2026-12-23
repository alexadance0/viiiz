import { expect, it, vi } from 'vitest'
import { get, put } from '@vercel/blob'
import { getEditorLink, inspectChart, saveChart, showChart } from './projects'
import { parseProject } from '../features/projects/project'
import { currencyData } from './currencyData.fixture'

vi.mock('./render', () => ({ renderChart: async (file: string) => ({ file, image: 'cG5n' }) }))

vi.mock('@vercel/blob', () => ({
  put: vi.fn(), head: vi.fn(async () => ({ etag: "original" })), get: vi.fn(), BlobNotFoundError: class extends Error {}, BlobPreconditionFailedError: class extends Error {},
}))

it('edits the same currency project across requests without losing data or nested styles', async () => {
  const input = { title: 'Валюты', kind: 'line' as const, xFormat: 'year' as const, xLabel: 'Год',
    yLabels: ['Доллар', 'Евро', 'Фунт', 'Иена', 'Другие'], ySuffix: '%',
    settings: { seriesStyles: { Евро: { color: '#004488', lineWidth: 3 } } },
    rows: currencyData.map(([x, ...values]) => ({ x, values })) }
  const created = await saveChart('store', input)
  if (!('structuredContent' in created)) throw Error(JSON.stringify(created))
  const { projectId, filename } = created.structuredContent
  const [path, body, options] = vi.mocked(put).mock.calls[1]
  const key = created._meta.viiiz.openKey!
  expect(key).toMatch(/^[a-f0-9]{64}$/)
  expect(JSON.stringify([created.content, created.structuredContent])).not.toContain(key)
  expect(vi.mocked(put).mock.calls[0][1]).toEqual(Buffer.from(created._meta.viiiz.blob, 'base64'))
  expect(options).toMatchObject({ access: 'private', ttlDays: 7 })
  expect(path).not.toContain(projectId)
  vi.mocked(get).mockImplementation(async () => ({
    statusCode: 200, stream: new Response(String(body)).body!, blob: { etag: 'W/"representation"' },
  } as unknown as NonNullable<Awaited<ReturnType<typeof get>>>))
  const base = { projectId: projectId!, revision: 1 }
  const updated = await saveChart('store', { ...base, changes: { title: 'Изменено', cells: [{ row: 26, column: 'Евро', value: 17 }],
    settings: { seriesStyles: { Евро: { color: '#cc3311' } } } } })
  if (!('_meta' in updated)) throw Error(JSON.stringify(updated))
  expect(updated.structuredContent).toMatchObject({ projectId, filename, revision: 2 })
  expect(vi.mocked(put).mock.calls[3][0]).toBe(path)
  expect(vi.mocked(put).mock.calls[3][2]).toMatchObject({ ifMatch: 'original', ttlDays: 7 })
  const project = parseProject(Buffer.from(updated._meta.viiiz.blob, 'base64').toString())
  expect(project.config).toMatchObject({ title: 'Изменено', numberSuffix: '%', seriesStyles: { Евро: { color: '#cc3311', lineWidth: 3 } } })
  expect(project.table.rows).toHaveLength(26)
  expect(project.table.rows[25]).toMatchObject({ Год: new Date(2024, 0, 1), Евро: 17, Доллар: 63.2 })
  for (const change of [{ revision: 2, changes: { title: 'stale' } }, { changes: { cells: [{ row: 1, column: 'Евро', value: 'bad' }] } }]) {
    expect(await saveChart('store', { ...base, ...change })).toMatchObject({ isError: true })
  }
  const current = await inspectChart('store', projectId!, false)
  expect(current.content[0]).toMatchObject({ type:'text', text: expect.stringContaining('"revision":1') })
  expect(JSON.stringify(current)).not.toContain(key)
  expect(await saveChart('store', { ...base, revision: 3, changes: { title: 'old' } })).toMatchObject({
    isError: true, content:[{ text: expect.stringContaining('Current revision: 1') }],
  })
  vi.spyOn(Date, 'now').mockReturnValueOnce(Date.now() + 8 * 86400000)
  expect(await saveChart('store', { ...base, changes: { title: 'expired' } })).toMatchObject({ isError: true })
  vi.restoreAllMocks()
  expect(updated._meta.viiiz.openKey).not.toEqual(key)
  expect(vi.mocked(put).mock.calls[2][1]).toEqual(Buffer.from(updated._meta.viiiz.blob, 'base64'))
  expect(updated.content).toContainEqual({ type: 'image', mimeType: 'image/png', data: 'cG5n' })
  const [, latest] = vi.mocked(put).mock.calls[3]
  const [snapshot, bytes] = vi.mocked(put).mock.calls[2]
  vi.mocked(get).mockImplementation(async p => ({
    statusCode: 200, stream: new Response(String(p === snapshot ? bytes : latest)).body!,
  } as unknown as NonNullable<Awaited<ReturnType<typeof get>>>))
  const card = await showChart('store', projectId!)
  expect(card).toMatchObject({ _meta: updated._meta, structuredContent: updated.structuredContent })
  expect(JSON.stringify(card.content)).not.toContain(updated._meta.viiiz.openKey!)
  for (const result of [created, updated, card]) {
    expect(result.content).not.toContainEqual(expect.objectContaining({ type: 'resource' }))
  }
  expect(card.content.some(item => item.type === 'image')).toBe(false)
  expect(put).toHaveBeenCalledTimes(4)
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
