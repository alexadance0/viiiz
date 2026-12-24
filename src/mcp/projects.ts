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
type Draft = { openKey?: string; snapshot?: string; input: ChartInput; filename: string; revision: number; expires: number }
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
  const { input } = draft
  let file: Buffer
  let image: string | undefined
  try {
    const base = createChartFile(input)
    const arrange = input.period || input.callouts?.some(n=>n.type==='text' && (n.x==null || (!input.composition && (n.to || n.arrows))))
    if (arrange && input.composition) return failure('Use explicit callouts inside composition panels.')
    file = Buffer.from(base)
    if (storeId || arrange || input.title.includes(' ')) {
      try {
        const rendered = await renderChart(base, { arrange: Boolean(arrange), period: input.period, callouts: input.callouts, image: Boolean(storeId) })
        file = Buffer.from(rendered.file)
        // Leave headroom for widget metadata and JSON envelope.
        if (rendered.image && rendered.image.length + 4 * Math.ceil(file.length / 3) < 4200000) image = rendered.image
      } catch (error) {
        if (arrange) throw error
        console.warn('MCP preview unavailable', error instanceof Error ? error.name : 'unknown')
      }
    }
  } catch (error) {
    return failure(error instanceof Error ? error.message : 'Invalid project')
  }
  if (file.length > 1500000) return failure('Project too large for MCP delivery.')
  if (storeId) {
    draft.expires = Date.now() + 7 * 86400000
    try {
      const openKey = randomBytes(32).toString('hex')
      await put(snapshotPath(openKey), file, { storeId, access: 'private', ttlDays: 7, addRandomSuffix: false })
      draft.snapshot = snapshotPath(openKey)
      draft.openKey = openKey
      await put(path(projectId), JSON.stringify(draft), { storeId, access: 'private', ttlDays: 7, ifMatch, addRandomSuffix: false })
    } catch (error) {
      return failure(error instanceof BlobPreconditionFailedError ? conflict : 'Could not save project. Retry later.')
    }
  }
  return chartCard(file, draft, storeId ? projectId : undefined, editing ? 'Updated' : 'Created', image)
}

function chartCard(file: Buffer, draft: Draft, projectId: string | undefined, action: string, image?: string) {
  const { openKey, filename, revision, input } = draft
  const sha256 = createHash('sha256').update(file).digest('hex')
  const blob = file.toString('base64')
  const state = projectId ? { projectId, revision } : {}
  const hint = projectId ? ' For further edits call update_chart with projectId ' + projectId + ' and revision ' + revision + '. Never display the edit key. For a missing card use show_chart once without editing. Only use get_editor_link for an explicit link request or if the card is still missing.' : ''
  const check = image ? ' Review the included PNG for clipping, collisions, labels and contrast. Do not attach it or call inspect_chart again.' : ' No PNG included. Do not claim a visual check.'
  return { structuredContent: { filename, bytes: file.length, ...state },
    _meta: { viiiz: { openKey, filename, sha256, blob, title: input.title, revision: projectId ? revision : undefined } }, content: [
      { type: 'text' as const, text: action + ' project. Widget display is not confirmed. Summarize briefly without technical details, extra charts or links. Never repeat an accepted edit.' + check + hint },
      ...(image ? [{ type: 'image' as const, mimeType: 'image/png', data: image }] : []),
    ] }
}

export async function showChart(storeId: string, projectId: string) {
  const options = { storeId, access: 'private' as const, useCache: false }
  try {
    const stored = await get(path(projectId), options)
    if (stored?.statusCode !== 200) return failure(expired)
    const draft: Draft = await new Response(stored.stream).json()
    if (draft.expires <= Date.now()) return failure(expired)
    if (!draft.snapshot) return failure('No saved snapshot. Use a previously downloaded project if available.')
    const snapshot = await get(draft.snapshot, options)
    if (snapshot?.statusCode !== 200) return failure(expired)
    const bytes = Buffer.from(await new Response(snapshot.stream).arrayBuffer())
    return chartCard(bytes, draft, projectId, 'Re-displayed existing')
  } catch {
    return failure('Could not load the saved card. Retry later.')
  }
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
      const { image: data } = await renderChart(file?.statusCode === 200 ? await new Response(file.stream).text() : createChartFile(input))
      if (!data) throw Error('Missing PNG')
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
    if (!draft.snapshot) return failure('This revision has no saved snapshot. Use a previously downloaded project if available.')
    const ticket = await issueTicket(storeId, draft.snapshot)
    if (!ticket) return failure('Saved snapshot unavailable. Use a previously downloaded project if available.')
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
