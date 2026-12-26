import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import { get, put } from '@vercel/blob'

export const day = 86400000
export const digest = (key:string) => createHash('sha256').update(key).digest('hex')
const projectPath = (locator:string) => 'mcp/' + locator + '.json'
export const statePath = (projectId:string) => projectPath(digest(projectId))
const archivePath = (version:string) => 'published/' + version + '.json'

// Unpublished data never has a read capability. Old split records use snapshot instead.
export type StoredVersion = { expires:number; openKey?:string; packedFile?:string }
export const pack = (file:Buffer) => gzipSync(file).toString('base64')
export const unpack = (file:string) => gunzipSync(Buffer.from(file,'base64'),{maxOutputLength:1500000})
export const newOpenKey = (id:string) => digest(id) + randomBytes(32).toString('hex')

// Before replacing a published version, preserve just the bytes and read capability.
// Retrying a failed conditional publish can only archive the same immutable version.
export async function archive(storeId:string, {expires,openKey,packedFile}:StoredVersion) {
  if(!packedFile || !openKey || expires<=Date.now()) return
  await put(archivePath(digest(openKey)),JSON.stringify({expires,openKey,packedFile}),{
    storeId,access:'private',addRandomSuffix:false,allowOverwrite:true,
    ttlDays:Math.max(1,Math.ceil((expires-Date.now())/day)),
  })
}

type RecordState = StoredVersion & { review?:{published?:StoredVersion} }
async function read(storeId:string,path:string):Promise<RecordState|undefined> {
  const blob=await get(path,{storeId,access:'private',useCache:false})
  if(blob?.statusCode===200) return new Response(blob.stream).json()
}

async function published(storeId:string,locator:string,version:string) {
  const state=await read(storeId,projectPath(locator))
  const current=state?.review ? state.review.published : state
  const saved=current?.openKey && digest(current.openKey)===version ? current : await read(storeId,archivePath(version))
  if(!saved?.openKey || !saved.packedFile || saved.expires<=Date.now() ||
    !saved.openKey.startsWith(locator) || digest(saved.openKey)!==version) return null
  return {key:saved.openKey,file:saved.packedFile}
}

// The public ticket contains only opaque locators, issuance time, nonce and MAC.
// The per-version secret stays out of the editor URL. No store write on issuance.
const sign = (key:string,body:string) => createHmac('sha256',key).update(body).digest()
export async function issueVersionTicket(storeId:string,key:string) {
  if(!/^[a-f0-9]{128}$/.test(key) || !await published(storeId,key.slice(0,64),digest(key))) return null
  return signTicket(key)
}

// Only for a read capability already verified against the published state.
export function signTicket(key:string) {
  const locator=key.slice(0,64), version=digest(key)
  const body=locator+version+Date.now().toString(16).padStart(12,'0')+randomBytes(16).toString('hex')
  return body+sign(key,body).toString('hex')
}

export async function redeemVersion(storeId:string,ticket:string) {
  if(!/^[a-f0-9]{236}$/.test(ticket)) return null
  const issued=parseInt(ticket.slice(128,140),16)
  const age=Date.now()-issued
  if(age<0 || age>=600000) return null
  const saved=await published(storeId,ticket.slice(0,64),ticket.slice(64,128))
  if(!saved || !timingSafeEqual(sign(saved.key,ticket.slice(0,-64)),Buffer.from(ticket.slice(-64),'hex'))) return null
  const file=unpack(saved.file)
  // A single create-only claim arbitrates concurrent requests across instances.
  const path='redeemed/'+digest(ticket)
  try {
    await put(path,'used',{storeId,access:'private',ttlDays:1,addRandomSuffix:false,allowOverwrite:false})
  } catch(error) {
    const claim=await get(path,{storeId,access:'private',useCache:false})
    await claim?.stream?.cancel()
    if(claim?.statusCode===200) return null
    throw error
  }
  return file
}
