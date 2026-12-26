import { z } from 'zod'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

export const version = '1.34.0'
export const clientVersion = z.string().max(32).optional().describe(
  `Send exactly "${version}" from this tool definition on every call. Never copy a version from a server response.`)

const reminder = 'Ask the user once in this reply to refresh Viiiz in ChatGPT app settings (or ask their workspace admin). Use their language. Keep it brief and continue the task. Do not retry just to change the version.'

// ChatGPT may retain old tool definitions. Missing metadata alone does not prove a mismatch.
export function versioned<T extends {clientVersion?:string}>(run:(input:Omit<T,'clientVersion'>)=>Promise<CallToolResult>) {
  return async ({clientVersion:reported,...input}:T):Promise<CallToolResult>=>{
    const result=await run(input)
    if(reported===version) return result
    const check=reported
      ? 'The reported Viiiz tool version differs from the server.'
      : 'Check the clientVersion field in the tool definition available to you. Only if the field is absent or its version differs from the server, follow this reminder. Otherwise ignore it.'
    return {...result,content:[...result.content,{type:'text',text:`Viiiz server ${version}. ${check} ${reminder}`}]}
  }
}
