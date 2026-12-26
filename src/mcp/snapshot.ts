import { digest, issueVersionTicket, redeemVersion } from './storedVersion'
import { randomBytes } from 'node:crypto'
import { get, put, BlobPreconditionFailedError } from '@vercel/blob'
import type { IncomingMessage, ServerResponse } from 'node:http'

export const snapshotPath = (key: string) => 'snapshots/' + digest(key) + '.viiiz'
const ticketPath = (key: string) => 'tickets/' + digest(key)

export async function issueTicket(storeId: string, path: string) {
  if (!/^snapshots\/[a-f0-9]{64}\.viiiz$/.test(path)) return null
  const file = await get(path, { storeId, access: 'private', useCache: false })
  await file?.stream?.cancel()
  if (file?.statusCode !== 200 || Date.now() >= file.blob.uploadedAt.getTime() + 7 * 86400000) return null
  const ticket = randomBytes(32).toString('hex')
  await put(ticketPath(ticket), path, { storeId, access: 'private', ttlDays: 1, addRandomSuffix: false })
  return ticket
}

export default async function snapshot(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') return res.writeHead(204, {
    'Access-Control-Allow-Headers': 'Authorization', 'Access-Control-Allow-Methods': 'POST',
  }).end()
  if (req.method !== 'POST') return res.writeHead(405, { Allow: 'POST' }).end()
  const key = /^Bearer ([a-f0-9]{64}|[a-f0-9]{128}|[a-f0-9]{236})$/.exec(req.headers.authorization ?? '')?.[1]
  const storeId = process.env.MCP_STORE_ID
  if (!storeId || !key) return res.writeHead(404).end()
  const read = { storeId, access: 'private' as const, useCache: false }
  const write = { storeId, access: 'private' as const, ttlDays: 1, addRandomSuffix: false }
  try {
    if (req.url?.split('?')[1] === 'issue') {
      const ticket = key.length === 128 ? await issueVersionTicket(storeId,key)
        : key.length === 64 ? await issueTicket(storeId, snapshotPath(key)) : null
      if (!ticket) return res.writeHead(404).end()
      return res.writeHead(200, { 'Content-Type': 'text/plain' }).end(ticket)
    }
    if (key.length === 236) {
      const file = await redeemVersion(storeId,key)
      if (!file) return res.writeHead(404).end()
      return res.writeHead(200, { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff' }).end(file)
    }
    if (key.length !== 64) return res.writeHead(404).end()
    const token = await get(ticketPath(key), read)
    if (token?.statusCode !== 200 || Date.now() >= token.blob.uploadedAt.getTime() + 600000) {
      await token?.stream?.cancel()
      return res.writeHead(404).end()
    }
    const path = await new Response(token.stream).text()
    if (!/^snapshots\/[a-f0-9]{64}\.viiiz$/.test(path)) return res.writeHead(404).end()
    // Only the first reader can replace the matching ETag, even across instances.
    await put(ticketPath(key), 'used', { ...write, ifMatch: token.blob.etag })
    const file = await get(path, read)
    if (file?.statusCode !== 200 || Date.now() >= file.blob.uploadedAt.getTime() + 7 * 86400000) {
      await file?.stream?.cancel()
      return res.writeHead(404).end()
    }
    const bytes = await new Response(file.stream).arrayBuffer()
    res.writeHead(200, { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff' }).end(Buffer.from(bytes))
  } catch (error) {
    res.writeHead(error instanceof BlobPreconditionFailedError ? 404 : 503).end()
  }
}
