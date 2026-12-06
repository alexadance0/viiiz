import { RichTextSelectionContext } from './RichTextSelectionContext'
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChartConfig, ChartTextStyle } from '../core/types'
import { annotationTextHtml, decorateTextRange, highlightTextRange, sanitizeAnnotationHtml } from '../core/annotationHtml'
import { TextFragmentToolbar } from './TextFragmentToolbar'

interface Props {
  id: string
  text: string
  starterText?: string
  html?: string
  style: ChartTextStyle
  left: number
  top: number
  width: number
  customFonts?: ChartConfig['customFonts']
  canvasBackground?: string
  singleLine?: boolean
  policy?: TextEditingPolicy
  rotation?: number
  onChange(html: string, text: string): void
  onStyleChange?(style: Partial<ChartTextStyle>): void
}

export interface TextEditingPolicy {
  richText: boolean
  multiline: boolean
  explicitNewlines: boolean
  styleToolbar: boolean
}

interface DisplayProps extends Omit<Props, 'id' | 'text' | 'customFonts' | 'onChange'> {
  html: string
  onSelect(): void
}

const blockStyle = (style: ChartTextStyle, left: number, top: number, width: number, rotation = 0): React.CSSProperties => ({
  left, top, width, fontFamily: style.fontFamily, fontSize: style.size, fontWeight: style.weight,
  fontStyle: style.italic ? 'italic' : 'normal', lineHeight: `${Math.round(style.size * style.lineHeight / 100)}px`,
  color: style.color, textAlign: style.align, transform: rotation ? `rotate(${rotation}deg)` : undefined, transformOrigin: rotation ? '50% 0' : undefined,
})
const sanitizeRichTextHtml = (html: string) => {
  const root = document.createElement('template')
  root.innerHTML = sanitizeAnnotationHtml(html)
  root.content.querySelectorAll<HTMLElement>('*').forEach((element) => {
    element.style.removeProperty('text-shadow')
    element.style.removeProperty('-webkit-text-stroke-color')
    element.style.removeProperty('-webkit-text-stroke-width')
    element.style.removeProperty('text-align')
  })
  return root.innerHTML
}

export function CanvasTextDisplay({ html, style, left, top, width, onSelect }: DisplayProps) {
  return <div className="canvas-rich-text-display" style={blockStyle(style, left, top, width)} onClick={(event) => { event.stopPropagation(); onSelect() }} dangerouslySetInnerHTML={{ __html: sanitizeRichTextHtml(html) }}/>
}

export function CanvasTextOverlay({ id, text, starterText, html, style, left, top, width, customFonts, canvasBackground = '#ffffff', singleLine = false, policy, rotation = 0, onChange, onStyleChange }: Props) {
  const setRichSelection = useContext(RichTextSelectionContext)?.setSelection
  const applyRef = useRef<(values: Partial<CSSStyleDeclaration>) => void>(() => {})
  const editing = policy ?? { richText: true, multiline: !singleLine, explicitNewlines: !singleLine, styleToolbar: !id.startsWith('category-') }
  const inputText = id.startsWith('category-') ? text.replace(/^\d+:/, '') : text
  const starterDraft = useRef(inputText === starterText && html == null)
  const clearStarter = starterDraft.current && inputText === starterText
  const editor = useRef<HTMLDivElement>(null), range = useRef<Range | null>(null), lastHtml = useRef(''), lastText = useRef('')
  const [toolbarStyle, setToolbarStyle] = useState(style)
  const [blockAlign, setBlockAlign] = useState(style.align)
  const syncToolbarStyle = useCallback(() => {
    const selectedNode = range.current?.startContainer
    const selectedElement = selectedNode && (selectedNode.nodeType === Node.ELEMENT_NODE ? selectedNode : selectedNode.parentElement) as HTMLElement | null
    const target = selectedElement && editor.current?.contains(selectedElement)
      ? selectedElement
      : editor.current?.querySelector<HTMLElement>('span[style], b, strong, i, em, u') ?? editor.current
    if (!target) return setToolbarStyle(style)
    const computed = window.getComputedStyle(target)
    const inline: CSSStyleDeclaration[] = []
    for (let element: HTMLElement | null = target; element && element !== editor.current; element = element.parentElement) inline.push(window.getComputedStyle(element))
    const underline = editor.current?.textContent
      ? inline.some((style) => style.textDecorationLine.includes('underline'))
      : style.underline
    const background = inline.find((style) => style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent')?.backgroundColor ?? 'transparent'
    setToolbarStyle({ ...style, fontFamily: computed.fontFamily || style.fontFamily, size: Math.round(Number.parseFloat(computed.fontSize)) || style.size, color: computed.color || style.color, weight: Number(computed.fontWeight) || style.weight, italic: computed.fontStyle === 'italic', underline, backgroundColor: background })
  }, [style])
  useLayoutEffect(() => {
    const incoming = clearStarter ? '' : sanitizeRichTextHtml(html ?? annotationTextHtml(inputText))
    if (editor.current && incoming !== lastHtml.current) editor.current.innerHTML = incoming
    lastHtml.current = incoming
    lastText.current = inputText
    requestAnimationFrame(syncToolbarStyle)
  }, [clearStarter, html, id, inputText, syncToolbarStyle])
  useLayoutEffect(() => { if (clearStarter) editor.current?.focus({ preventScroll: true }) }, [clearStarter, id])
  useEffect(() => setBlockAlign(style.align), [style.align])
  useEffect(() => {
    const selected = range.current
    if (!setRichSelection) return
    const fragment = selected && editor.current?.contains(selected.commonAncestorContainer) && !selected.collapsed && selected.toString() !== editor.current?.textContent
    setRichSelection((current) => {
      if (!fragment) return current?.field === id ? null : current
      if (current?.field === id && JSON.stringify(current.style) === JSON.stringify(toolbarStyle)) return current
      return { field: id, style: toolbarStyle, apply: (values) => applyRef.current({
        ...(values.fontFamily != null ? { fontFamily: values.fontFamily } : {}),
        ...(values.size != null ? { fontSize: `${values.size}px` } : {}),
        ...(values.color != null ? { color: values.color } : {}),
        ...(values.weight != null ? { fontWeight: String(values.weight) } : {}),
        ...(values.italic != null ? { fontStyle: values.italic ? 'italic' : 'normal' } : {}),
        ...(values.underline != null ? { textDecoration: values.underline ? 'underline' : 'none' } : {}),
        ...(values.backgroundColor != null ? { backgroundColor: values.backgroundColor } : {}),
      }) }
    })
  }, [toolbarStyle, id, setRichSelection])
  useEffect(() => () => { setRichSelection?.((current) => current?.field === id ? null : current) }, [id, setRichSelection])
  const remember = () => {
    const selection = window.getSelection()
    if (selection?.rangeCount && editor.current?.contains(selection.anchorNode)) {
      range.current = selection.getRangeAt(0).cloneRange()
      syncToolbarStyle()
    }
  }
  const save = () => {
    const element = editor.current
    if (!element) return
    if (clearStarter && element.textContent && (style.underline || style.backgroundColor)) {
      const span = document.createElement('span')
      if (style.underline) span.style.textDecoration = 'underline'
      if (style.backgroundColor) span.style.backgroundColor = style.backgroundColor
      span.append(...element.childNodes)
      element.append(span)
      const caret = document.createRange()
      caret.selectNodeContents(span)
      caret.collapse(false)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(caret)
    }
    starterDraft.current = false
    const sanitized = sanitizeRichTextHtml(element.innerHTML)
    lastHtml.current = sanitized
    const plain = element.innerText.replace(/\n+$/, '')
    lastText.current = plain
    onChange(sanitized, plain)
  }
  const restore = () => {
    if (!range.current || !editor.current?.contains(range.current.commonAncestorContainer)) return false
    const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range.current)
    return true
  }
  const selectAll = () => {
    if (!editor.current) return false
    const next = document.createRange()
    next.selectNodeContents(editor.current)
    range.current = next
    restore()
    return true
  }
  const selectedRange = () => (restore() && range.current && !range.current.collapsed ? range.current : null)
  const activeRange = () => selectedRange() ?? (selectAll() ? range.current : null)
  const syncBlockStyle = (values: Partial<CSSStyleDeclaration>) => {
    const next: Partial<ChartTextStyle> = {}
    if (values.fontFamily) next.fontFamily = values.fontFamily
    if (values.fontSize) next.size = Number.parseFloat(values.fontSize) || style.size
    if (values.color) next.color = values.color
    if (values.fontStyle) next.italic = values.fontStyle === 'italic'
    if (values.textDecoration) next.underline = values.textDecoration.includes('underline')
    if (values.backgroundColor) next.backgroundColor = values.backgroundColor
    if (values.fontWeight) next.weight = Number(values.fontWeight) || style.weight
    if (!Object.keys(next).length) return false
    onStyleChange?.(next)
    return true
  }
  const apply = (values: Partial<CSSStyleDeclaration>) => {
    const selection = selectedRange()
    if ((!selection || selection.toString() === editor.current?.textContent) && syncBlockStyle(values)) return
    const currentRange = selection ?? activeRange()
    if (!currentRange) return
    if (values.backgroundColor || values.textDecoration) {
      range.current = values.backgroundColor ? highlightTextRange(currentRange, values.backgroundColor) : decorateTextRange(currentRange, values.textDecoration!)
      restore(); save(); syncToolbarStyle()
      return
    }
    const span = document.createElement('span'); Object.assign(span.style, values)
    try { currentRange.surroundContents(span) } catch { span.append(currentRange.extractContents()); currentRange.insertNode(span) }
    span.querySelectorAll<HTMLElement>('*').forEach((element) => Object.assign(element.style, values))
    const next = document.createRange(); next.selectNodeContents(span); range.current = next; restore(); save()
    syncToolbarStyle()
  }
  applyRef.current = apply
  const command = (name: 'bold' | 'italic' | 'underline') => {
    const currentRange = selectedRange()
    const node = currentRange?.startContainer ?? editor.current
    if (!node) return
    const element = (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement) as HTMLElement | null
    const computed = element ? window.getComputedStyle(element) : null
    if (name === 'bold') apply({ fontWeight: computed && (computed.fontWeight === 'bold' || Number(computed.fontWeight) >= 600) ? '400' : '700' })
    else if (name === 'italic') apply({ fontStyle: computed?.fontStyle === 'italic' ? 'normal' : 'italic' })
    else apply({ textDecoration: toolbarStyle.underline ? 'none' : 'underline' })
  }
  const setAlignment = (align: ChartTextStyle['align']) => {
    setBlockAlign(align); onStyleChange?.({ align })
  }
  return <div className="canvas-rich-text" style={blockStyle({ ...style, align: blockAlign }, left, top, width, rotation)}>
    {editing.styleToolbar && (
      <TextFragmentToolbar anchorRef={editor} style={toolbarStyle} customFonts={customFonts} strokeColor={canvasBackground} onBeforeAction={remember} onApply={apply} alignment={blockAlign} onAlignmentChange={setAlignment} onCommand={command}/>
    )}
    <div ref={editor} className="canvas-rich-text-content" style={editing.multiline ? { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } : { whiteSpace: 'pre', overflowWrap: 'normal' }} contentEditable suppressContentEditableWarning onInput={save} onMouseUp={remember} onKeyUp={remember} onKeyDown={(event) => { if (event.key === 'Enter' && !editing.explicitNewlines) event.preventDefault() }} onPaste={(event) => { event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain')); save() }}/>
  </div>
}
