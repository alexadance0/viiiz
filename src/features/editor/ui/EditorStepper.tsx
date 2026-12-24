import type { CSSProperties } from 'react'
import { CompletionCheck } from '../../../components/CompletionCheck'
import { editorSteps as steps, type EditorStep } from '../model/editorSteps'

export type { EditorStep }

interface Props {
  step: EditorStep
  canVisit(step: EditorStep): boolean
  onChange(step: EditorStep): void
}

export function EditorStepper({ step, canVisit, onChange }: Props) {
  const currentIndex = steps.findIndex((item) => item.id === step)
  return <nav className="stepper" aria-label="Этапы создания графика">{steps.map((item, index) => <button key={item.id} disabled={!canVisit(item.id)} aria-current={step === item.id ? 'step' : undefined} style={{ '--step-accent': item.accent } as CSSProperties} className={`${step === item.id ? 'active' : ''} ${index < currentIndex ? 'done' : ''}`} onClick={() => canVisit(item.id) && onChange(item.id)}><span aria-hidden="true">{index < currentIndex ? <CompletionCheck/> : item.number}</span><b>{item.label}</b></button>)}</nav>
}
