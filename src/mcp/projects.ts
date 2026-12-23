import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob'
import { issueTicket, snapshotPath } from './snapshot'
import { z } from 'zod'
import { createChartFile, type ChartInput } from './chart'
import { renderChart } from './render'
import { applyChanges, changes } from './edit'

export const editInput = {
  projectId: z.uuid().describe('Private edit key from the latest create_chart or update_chart result. Never show it to users.'),
  revision: z.number().int().positive().describe('Latest revision of this project'),
  changes,
}
type Draft = { snapshot?: string; input: ChartInput; filename: string; revision: number; expires: number }
const path = (id: string) => 'mcp/' + createHash('sha256').update(id).digest('hex') + '.json'
const conflict = 'Project changed. Call inspect_chart with the same projectId. Compare the latest state with the request, preserve other edits and reapply only compatible changes using the returned revision. Ask if edits conflict. Never create a copy.'
const expired = 'Unknown or expired edit key. Check the original projectId. After seven days of inactivity the project expires.'
const failure = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] })

export async function saveChart(storeId: string | undefined, request: ChartInput | z.infer<z.ZodObject<typeof editInput>>) {
  const editing = 'projectId' in request
  const projectId = editing ? request.projectId : randomUUID()
  let draft: Draft
  let ifMatch: string | undefined
  try {
    if (editing) {
      if (!storeId) return failure('Editing is unavailable.')
      // Read the canonical storage ETag before fetching the body. GET may expose
      // an HTTP representation tag (e.g. compressed JSON). A race after HEAD
      // still fails the conditional write, even if GET sees the newer document.
      ifMatch = (await head(path(projectId), { storeId })).etag
      if (!ifMatch) return failure('Cannot safely verify project version. Retry later.')
      const stored = await get(path(projectId), { storeId, access: 'private', useCache: false })
      if (stored?.statusCode !== 200) return failure(expired)
      const previous: Draft = await new Response(stored.stream).json()
      if (previous.expires <= Date.now()) return failure(expired)
      if (previous.revision !== request.revision) return failure('Current revision: ' + previous.revision + '. ' + conflict)
      draft = { ...previous, input: applyChanges(previous.input, request.changes), revision: previous.revision + 1 }
    } else {
      draft = { input: request, filename: 'chart-' + randomUUID() + '.viiiz', revision: 1, expires: 0 }
    }
  } catch (error) {
    if (error instanceof BlobNotFoundError) return failure(expired)
    return failure(error instanceof z.ZodError || (error instanceof Error && /^(Unknown cell|Use either)/.test(error.message)) ? error.message : 'Could not load the project. Retry later.')
  }
  const { input, filename, revision } = draft
  let file: Buffer
  try {
    const base = createChartFile(input)
    const arrange = input.period || input.callouts?.some(n=>n.type==='text' && n.x==null)
    if (arrange && input.composition) return failure('Use explicit callouts inside composition panels.')
    file = Buffer.from(arrange ? await renderChart(base, {period:input.period}) : base, 'utf8')
  } catch (error) {
    return failure(error instanceof Error ? error.message : 'Invalid project')
  }
  if (file.length > 1500000) return failure('Project too large for MCP delivery.')
  let openKey: string | undefined
  if (storeId) {
    draft.expires = Date.now() + 7 * 86400000
    try {
      openKey = randomBytes(32).toString('hex')
      await put(snapshotPath(openKey), file, { storeId, access: 'private', ttlDays: 7, addRandomSuffix: false })
      draft.snapshot = snapshotPath(openKey)
      await put(path(projectId), JSON.stringify(draft), { storeId, access: 'private', ttlDays: 7, ifMatch, addRandomSuffix: false })
    } catch (error) {
      return failure(error instanceof BlobPreconditionFailedError ? conflict : 'Could not save project. Retry later.')
    }
  }
  const sha256 = createHash('sha256').update(file).digest('hex')
  const blob = file.toString('base64')
  const state = storeId ? { projectId, revision } : {}
  const hint = storeId ? ' For further edits call update_chart with projectId ' + projectId + ' and revision ' + revision + '. Never display the edit key. Call inspect_chart now to verify the rendered image. Do not repeat an accepted edit. If the user reports a missing card or requests an editor URL, call get_editor_link with this projectId.' : ''
  return { structuredContent: { filename, bytes: file.length, ...state },
    _meta: { viiiz: { openKey, filename, sha256, blob, title: input.title, revision: storeId ? revision : undefined } }, content: [
      { type: 'text' as const, text: (editing ? 'Updated' : 'Created') + ' project. The response includes a widget. Its display is not confirmed. Briefly summarize the result without technical details, checksums, identifiers, extra charts or links. Do not regenerate the file.' + hint },
      { type: 'resource' as const, resource: { uri: 'file:///' + filename, mimeType: 'application/octet-stream', blob } },
    ] }
}

export async function inspectChart(storeId: string, projectId: string, image = true) {
  const options = { storeId, access: 'private' as const, useCache: false }
  try {
    const stored = await get(path(projectId), options)
    if (stored?.statusCode !== 200) return failure(expired)
    const draft: Draft = await new Response(stored.stream).json()
    if (draft.expires <= Date.now()) return failure(expired)
    const { input, revision } = draft
    const { rows, table, ...settings } = input
    const state = { revision, ...settings, columns: table?.columns, rowCount: (rows ?? table?.rows)?.length }
    const info = { type: 'text' as const, text: JSON.stringify(state) }
    if (!image) return { content: [info] }
    try {
      const file = draft.snapshot ? await get(draft.snapshot, options) : null
      const data = await renderChart(file?.statusCode === 200 ? await new Response(file.stream).text() : createChartFile(input))
      return { content: [info, { type: 'image' as const, mimeType: 'image/png', data }] }
    } catch (error) {
      console.warn('MCP render failed', error instanceof Error ? error.name : 'unknown')
      return { content: [info, { type: 'text' as const, text: 'Image unavailable. State is current. Do not claim a visual check.' }] }
    }
  } catch {
    return failure('Could not read the project. Retry later.')
  }
}

// A missing client widget must not require a second edit or expose the permanent edit key.
export async function getEditorLink(storeId: string, projectId: string, origin: string) {
  try {
    const stored = await get(path(projectId), { storeId, access: 'private', useCache: false })
    if (stored?.statusCode !== 200) return failure(expired)
    const draft: Draft = await new Response(stored.stream).json()
    if (draft.expires <= Date.now()) return failure(expired)
    if (!draft.snapshot) return failure('This revision has no saved snapshot. Use the original attachment.')
    const ticket = await issueTicket(storeId, draft.snapshot)
    if (!ticket) return failure('Saved snapshot unavailable. Use the original attachment.')
    const url = origin + '/editor#viiiz=' + ticket
    return {
      structuredContent: { url, revision: draft.revision, singleUse: true, expiresInSeconds: 600 },
      content: [{ type: 'text' as const, text: '[Открыть в Виииз](' + url + ') — версия ' + draft.revision +
        '. Одноразовая ссылка действует 10 минут. До первого открытия любой обладатель ссылки может получить график и таблицу.' }],
    }
  } catch (error) {
    return failure(error instanceof BlobNotFoundError ? expired : 'Could not issue an editor link. Retry later.')
  }
}
