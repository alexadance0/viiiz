import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, expect, it, vi } from 'vitest'
import { get, put, BlobPreconditionFailedError } from '@vercel/blob'
import snapshot, { snapshotPath } from './snapshot'

vi.mock('@vercel/blob', () => ({ get: vi.fn(), put: vi.fn(), BlobPreconditionFailedError: class extends Error {} }))
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks() })

async function request(method: string, key: string, url = '/api/snapshot') {
  vi.stubEnv('MCP_STORE_ID', 'store')
  const res = { setHeader: vi.fn(), writeHead: vi.fn().mockReturnThis(), end: vi.fn() }
  await snapshot({ method, url, headers: { authorization: 'Bearer ' + key } } as IncomingMessage, res as unknown as ServerResponse)
  expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store')
  return { status: res.writeHead.mock.calls[0][0], data: res.end.mock.calls[0][0] }
}

it('issues a distinct one-time ticket, fails closed on expiry, replay and concurrent reads', async () => {
  const key = 'a'.repeat(64)
  expect((await request('GET', key)).status).toBe(405)
  expect((await request('POST', '../draft')).status).toBe(404)
  expect(get).not.toHaveBeenCalled()
  const file = (data: string, age = 0) => ({
    statusCode: 200, stream: new Response(data).body, blob: { uploadedAt: new Date(Date.now() - age), etag: 'fresh' },
  } as unknown as NonNullable<Awaited<ReturnType<typeof get>>>)
  const issue = () => request('POST', key, '/api/snapshot?issue')
  vi.mocked(get).mockResolvedValueOnce(null).mockResolvedValueOnce(file('chart', 7 * 86400000)).mockResolvedValueOnce(file('chart'))
  expect((await issue()).status).toBe(404)
  expect((await issue()).status).toBe(404)
  const ticket = (await issue()).data
  expect(ticket).toMatch(/^[a-f0-9]{64}$/)
  expect(ticket).not.toBe(key)
  const [path, content] = vi.mocked(put).mock.calls[0]
  expect(path).not.toContain(ticket)
  expect(content).toBe(snapshotPath(key))
  const redeem = () => request('POST', ticket)
  vi.mocked(get).mockResolvedValueOnce(file(snapshotPath(key), 600000)).mockResolvedValueOnce(file('used'))
  expect((await redeem()).status).toBe(404)
  expect((await redeem()).status).toBe(404)
  vi.mocked(get).mockImplementation(async p => file(p === path ? snapshotPath(key) : 'chart'))
  let consumed = false
  vi.mocked(put).mockImplementation(async (p, value, options) => {
    expect([p, value, options.ifMatch]).toEqual([path, 'used', 'fresh'])
    if (consumed) throw new BlobPreconditionFailedError()
    consumed = true
    return {} as Awaited<ReturnType<typeof put>>
  })
  const results = await Promise.all([redeem(), redeem()])
  expect(results.map(r => r.status).sort()).toEqual([200, 404])
  expect(results.find(r => r.status === 200)?.data).toEqual(Buffer.from('chart'))
})
