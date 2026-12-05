import { useId, type ReactNode } from 'react'
import './IconRadioGroup.css'

export interface IconRadioOption<Value extends string> {
  value: Value
  label: string
  icon?: ReactNode
  text?: string
}

export function IconRadioGroup<Value extends string>({ label, value, options, onChange }: {
  label: string
  value: Value
  options: readonly IconRadioOption<Value>[]
  onChange(value: Value): void
}) {
  const name = useId()
  return <fieldset className="icon-radio-group">
    <legend>{label}</legend>
    <div className="icon-radio-options">
      {options.map((option) => <label className="icon-radio-option" key={option.value} title={option.label}>
        <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)}/>
        <span className="sr-only">{option.label}</span>
        {option.icon && <svg viewBox="0 0 36 24" aria-hidden="true">{option.icon}</svg>}
        {option.text && <span className="icon-radio-text" aria-hidden="true">{option.text}</span>}
      </label>)}
    </div>
  </fieldset>
}
