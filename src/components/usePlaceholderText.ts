import { useState } from 'react'

export function usePlaceholderText(value: string, placeholder: string | undefined, onChange: (value: string) => void) {
  const [cleared, setCleared] = useState(false)
  return {
    value: cleared && value === placeholder ? '' : value,
    onFocus: () => setCleared(value === placeholder),
    onBlur: () => setCleared(false),
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setCleared(false)
      onChange(event.currentTarget.value)
    },
  }
}
