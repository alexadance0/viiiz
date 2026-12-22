import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { get, put, BlobPreconditionFailedError } from '@vercel/blob'
import { snapshotPath } from './snapshot'
import { z } from 'zod'
import { createChartFile, type ChartInput } from './chart'
import { applyChanges, changes } from './edit'

export const editInput = {
  projectId: z.uuid().describe('Private edit key from the latest create_chart or update_chart result. Never show it to users.'),
  revision: z.number().int().positive().describe('Latest revision of this project'),
  changes,
}
type Draft = { input: ChartInput; filename: string; revision: number; expires: number }
const path = (id: string) => 'mcp/' + createHash('sha256').update(id).digest('hex') + '.json'
const conflict = 'The project has changed. Do not overwrite or create a copy. Use the latest revision from the chat.'
const failure = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] })

export async function saveChart(storeId: string | undefined, request: ChartInput | z.infer<z.ZodObject<typeof editInput>>) {
  const editing = 'projectId' in request
  const projectId = editing ? request.projectId : randomUUID()
  let draft: Draft
  let ifMatch: string | undefined
  try {
    if (editing) {
      if (!storeId) return failure('Editing is unavailable.')
      const stored = await get(path(projectId), { storeId, access: 'private', useCache: false })
      if (stored?.statusCode !== 200) return failure('Unknown or expired project.')
      const previous: Draft = await new Response(stored.stream).json()
      if (previous.expires <= Date.now()) return failure('Unknown or expired project.')
      if (previous.revision !== request.revision) return failure(conflict)
      ifMatch = stored.blob.etag
      draft = { ...previous, input: applyChanges(previous.input, request.changes), revision: previous.revision + 1 }
    } else {
      draft = { input: request, filename: 'chart-' + randomUUID() + '.viiiz', revision: 1, expires: 0 }
    }
  } catch (error) {
    return failure(error instanceof z.ZodError || (error instanceof Error && /^(Unknown cell|Use either)/.test(error.message)) ? error.message : 'Could not load the project. Retry later.')
  }
  const { input, filename, revision } = draft
  let file: Buffer
  try {
    file = Buffer.from(createChartFile(input), 'utf8')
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
      await put(path(projectId), JSON.stringify(draft), { storeId, access: 'private', ttlDays: 7, ifMatch, addRandomSuffix: false })
    } catch (error) {
      return failure(error instanceof BlobPreconditionFailedError ? conflict : 'Could not save project. Retry later.')
    }
  }
  const sha256 = createHash('sha256').update(file).digest('hex')
  const blob = file.toString('base64')
  const state = storeId ? { projectId, revision } : {}
  const hint = storeId ? ' For further edits call update_chart with projectId ' + projectId + ' and revision ' + revision + '. Never display the edit key.' : ''
  return { structuredContent: { filename, bytes: file.length, ...state },
    _meta: { viiiz: { openKey, filename, sha256, blob, title: input.title, revision: storeId ? revision : undefined } }, content: [
      { type: 'text' as const, text: (editing ? 'Updated' : 'Created') + ' project. The widget shows the chart, editor and download buttons. Briefly summarize the result without technical details, checksums, identifiers, extra charts or links. Do not regenerate the file.' + hint },
      { type: 'resource' as const, resource: { uri: 'file:///' + filename, mimeType: 'application/octet-stream', blob } },
    ] }
}
