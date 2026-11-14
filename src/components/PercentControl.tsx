import { startTransition, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { NumberInput } from './NumberInput'
import { frameTask } from './frameTask'

interface Props {
  label: string
  value: number
  min?: number
  max?: number
  onValueChange(value: number): void
}

export function PercentControl({ label, value, min = 0, max = 100, onValueChange }: Props) {
  const id = useId(), dragging = useRef(false)
  const [draft, setDraft] = useState(value)
  const change = useRef(onValueChange)
  change.current = onValueChange
  const updates = useMemo(() => frameTask<number>((next) => startTransition(() => change.current(next))), [])
  useEffect(() => { if (!dragging.current) setDraft(value) }, [value])
  useEffect(() => () => updates.cancel(), [updates])
  const finish = () => { updates.flush(); dragging.current = false }
  return <div className="settings-percent" title="0% — полностью прозрачно, 100% — полностью непрозрачно.">
    <label id={`${id}-label`} htmlFor={`${id}-value`}>{label}</label>
    <div className="settings-percent-controls">
      <input type="range" min={min} max={max} step={0.1} value={draft} aria-labelledby={`${id}-label`} aria-valuetext={`${draft}%`} style={{ '--range-progress': `${(draft - min) / (max - min) * 100}%` } as CSSProperties} onPointerDown={() => { dragging.current = true }} onPointerUp={finish} onPointerCancel={finish} onBlur={finish} onKeyUp={finish} onChange={(event) => { const next = Number(event.target.value); setDraft(next); updates.schedule(next) }}/>
      <NumberInput id={`${id}-value`} aria-labelledby={`${id}-label`} min={min} max={max} step={0.1} value={draft} onValueChange={(next) => { setDraft(next); updates.cancel(); change.current(next) }}/>
    </div>
  </div>
}
