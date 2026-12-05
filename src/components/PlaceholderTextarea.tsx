import { usePlaceholderText } from './usePlaceholderText'

export function PlaceholderTextarea({ value, starterText, onChange, ...props }: {
  value: string
  starterText?: string
  onChange(value: string): void
  placeholder?: string
  rows?: number
}) {
  const text = usePlaceholderText(value, starterText, onChange)
  return <textarea {...props} {...text}/>
}
