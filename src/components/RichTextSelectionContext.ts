import { createContext, type Dispatch, type SetStateAction } from 'react'
import type { ChartTextStyle } from '../core/types'

export interface RichTextSelection {
  field: string
  style: ChartTextStyle
  apply(values: Partial<ChartTextStyle>): void
}
export const RichTextSelectionContext = createContext<{
  selection: RichTextSelection | null
  setSelection: Dispatch<SetStateAction<RichTextSelection | null>>
} | null>(null)
