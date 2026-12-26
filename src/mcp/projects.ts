import { reviewPrompt, reviewViews } from './visualReview'
import { createHash, randomUUID } from 'node:crypto'
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob'
import { issueTicket } from './snapshot'
import { archive, signTicket, newOpenKey, pack, unpack, statePath as path, type StoredVersion } from './storedVersion'
import { z } from 'zod'
import { createDraft, createChartFile, type ChartInput } from './chart'
import { renderChart } from './render'
import { applyChanges, changes } from './edit'

export const editInput = {
  projectId: z.uuid().describe('Private edit key from the latest create_chart or update_chart result. Never show it to users.'),
  revision: z.number().int().positive().describe('Latest revision of this project'),
  changes,
}
type Saved = StoredVersion & { suggestions?: string[]; snapshot?: string; input: ChartInput; filename: string; revision: number }
const maxIterations = 3
type Draft = Saved & { review?: { iteration: number; published?: Saved } }
async function readFile(storeId:string, saved:Saved) {
  if (saved.packedFile) return unpack(saved.packedFile)
  if (!saved.snapshot) return null
  const snapshot = await get(saved.snapshot, {storeId,access:'private',useCache:false})
  return snapshot?.statusCode === 200 ? Buffer.from(await new Response(snapshot.stream).arrayBuffer()) : null
}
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
      const iteration = (previous.review?.iteration ?? 0) + 1
      if (iteration > maxIterations) return failure('Review limit reached. Call show_chart with the current projectId and revision now. Do not retry or create a copy.')
      const published = previous.review ? previous.review.published : previous
      draft = { filename:previous.filename, expires:0, review: { iteration, published }, input: applyChanges(previous.input, request.changes), revision: previous.revision + 1 }
    } else {
      draft = { review: { iteration: 1 }, input: request, filename: 'chart-' + randomUUID() + '.viiiz', revision: 1, expires: 0 }
    }
  } catch (error) {
    if (error instanceof BlobNotFoundError) return failure(expired)
    return failure(error instanceof z.ZodError || (error instanceof Error && /^(Unknown cell|Use either)/.test(error.message)) ? error.message : 'Could not load the project. Retry later.')
  }
  const { input } = draft
  let file: Buffer
  let views: ReturnType<typeof reviewViews> = []
  let quality: import('./quality').Quality | undefined
  try {
    const { file:base, period, callouts } = createDraft(input)
    const rootLayout = period || callouts?.some(n=>n.type==='text' && (n.x==null || (!input.composition && (n.to || n.arrows))))
    if (rootLayout && input.composition) return failure('Put automatic notes in composition.panels[i].callouts.')
    const panelNotes=input.composition?.panels.map(panel=>panel.callouts)
    const arrange=Boolean(rootLayout || panelNotes?.some(notes=>notes?.length))
    file = Buffer.from(base)
    if (storeId || arrange || input.title.includes(' ')) {
      try {
        const rendered = await renderChart(base, { arrange, period, callouts, panelNotes, image: Boolean(storeId) })
        file = Buffer.from(rendered.file)
        quality = rendered.quality
        views = reviewViews(rendered)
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
      draft.packedFile = pack(file)
      await put(path(projectId), JSON.stringify(draft), { storeId, access: 'private', ttlDays: 7, ifMatch, addRandomSuffix: false })
    } catch (error) {
      return failure(error instanceof BlobPreconditionFailedError ? conflict : 'Could not save project. Retry later.')
    }
  }
  if (!storeId) return chartCard(file, draft, undefined, 'Created')
  const iteration = draft.review!.iteration
  const remaining = maxIterations - iteration
  const review = reviewPrompt(input,views.length,iteration,remaining)
  const state = { projectId, revision:draft.revision, iteration, remaining, review, quality:quality ?? null }
  return { structuredContent: state, content: [
    { type:'text' as const, text: JSON.stringify(state) }, ...views,
  ] }
}

function chartCard(file: Buffer, draft: Saved, projectId: string | undefined, action: string) {
  const { openKey, filename, revision, input } = draft
  const sha256 = createHash('sha256').update(file).digest('hex')
  const blob = file.toString('base64')
  const state = projectId ? { projectId, revision } : {}
  const hint = projectId ? ' Stop now. Only for a NEW user request use update_chart with projectId ' + projectId + ' and revision ' + revision + '. Keep the edit key private.' : ''
  return { structuredContent: { filename, bytes: file.length, ...state },
    _meta: { viiiz: { openKey, ...(projectId && draft.suggestions?.length && { suggestions: draft.suggestions }), filename, sha256, blob, title: input.title, revision: projectId ? revision : undefined } }, content: [
      { type: 'text' as const, text: action + ' project. Widget display is not confirmed. Summarize briefly without technical details, extra charts or links. Never repeat an accepted edit.' + hint },
    ] }
}

// Confirm the exact revision reviewed. A recovery request without a revision
// may only read the last published file, including while an edit is pending.
export async function showChart(storeId: string, projectId: string, revision?: number, suggestions?: string[]) {
  const options = { storeId, access: 'private' as const, useCache: false }
  try {
    const ifMatch = revision ? (await head(path(projectId), {storeId})).etag : undefined
    const stored = await get(path(projectId), options)
    if (stored?.statusCode !== 200) return failure(expired)
    const current: Draft = await new Response(stored.stream).json()
    if (current.expires <= Date.now()) return failure(expired)
    if (revision && current.revision !== revision) return failure(conflict)
    if (revision && !current.review) return failure('Already finalized. Stop. Only recover without revision if the user requests it.')
    const { review, ...latest } = current
    const draft = revision ? { ...latest, suggestions } : review ? review.published : latest
    if (!draft) return failure('No published card. Provide the reviewed revision to finalize.')
    if (draft.expires <= Date.now()) return failure(expired)
    const bytes = await readFile(storeId,draft)
    if (!bytes) return failure(expired)
    if (revision) {
      if (!ifMatch) return failure('Cannot safely verify project version. Retry later.')
      if (review?.published) await archive(storeId,review.published)
      if (draft.packedFile) draft.openKey = newOpenKey(projectId)
      await put(path(projectId), JSON.stringify(draft), { storeId, access:'private', ttlDays:7, ifMatch, addRandomSuffix:false })
    }
    return chartCard(bytes, draft, projectId, revision ? 'Finalized' : 'Re-displayed existing')
  } catch (error) {
    return failure(error instanceof BlobPreconditionFailedError ? conflict : 'Could not load the saved card. Retry later.')
  }
}

export async function inspectChart(storeId: string, projectId: string, image = true, offset = 0) {
  const options = { storeId, access: 'private' as const, useCache: false }
  try {
    const stored = await get(path(projectId), options)
    if (stored?.statusCode !== 200) return failure(expired)
    const draft: Draft = await new Response(stored.stream).json()
    if (draft.expires <= Date.now()) return failure(expired)
    const { input, revision } = draft
    const { rows, table, ...settings } = input
    const state = { revision, iteration: draft.review?.iteration, remaining: draft.review ? maxIterations-draft.review.iteration : undefined, ...settings, columns: table?.columns, rowCount: (rows ?? table?.rows)?.length }
    const info = { type: 'text' as const, text: JSON.stringify(state) }
    if (!image) return { content: [info] }
    try {
      const file = await readFile(storeId,draft)
      const rendered = await renderChart(file?.toString() ?? createChartFile(input), undefined, offset)
      const views = reviewViews(rendered)
      if (!views.length) throw Error('Missing PNG')
      const review = draft.review && reviewPrompt(input,views.length,draft.review.iteration,maxIterations-draft.review.iteration,true)
      return { content: [{ ...info, text: JSON.stringify({...state,review,quality:rendered.quality??null}) }, ...views] }
    } catch (error) {
      console.warn('MCP render failed', error instanceof Error ? error.name : 'unknown')
      return { content: [info, { type: 'text' as const, text: draft.review ? reviewPrompt(input,0,draft.review.iteration,maxIterations-draft.review.iteration,true) : 'Image unavailable. State is current. Do not claim a visual check.' }] }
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
    const current: Draft = await new Response(stored.stream).json()
    const draft = current.review ? current.review.published : current
    if (!draft) return failure('Finalize the reviewed draft with show_chart first.')
    if (draft.expires <= Date.now()) return failure(expired)
    const ticket = draft.packedFile && draft.openKey ? signTicket(draft.openKey)
      : draft.snapshot ? await issueTicket(storeId,draft.snapshot) : null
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
