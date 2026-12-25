import { Minus, Plus } from 'lucide-react'

export const MAX_SERVINGS = 50

type Props = { value: number | null; onChange: (value: number) => void }

export function ServingsStepper({ value, onChange }: Props) {
  return (
    <div className="stepper">
      <button type="button" aria-label="Færre porsjoner" disabled={value === null || value <= 1} onClick={() => onChange((value ?? 0) - 1)}>
        <Minus size={18} aria-hidden />
      </button>
      <span aria-live="polite">
        {value === null ? 'Velg antall' : `${value} ${value === 1 ? 'person' : 'personer'}`}
      </span>
      <button type="button" aria-label="Flere porsjoner" disabled={value !== null && value >= MAX_SERVINGS} onClick={() => onChange((value ?? 0) + 1)}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  )
}
