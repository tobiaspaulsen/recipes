import { Minus, Plus } from 'lucide-react'

const MAX_SERVINGS = 50

type Props = { value: number; onChange: (value: number) => void }

export function ServingsStepper({ value, onChange }: Props) {
  return (
    <div className="stepper">
      <button type="button" aria-label="Færre porsjoner" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <Minus size={18} aria-hidden />
      </button>
      <span aria-live="polite">
        {value} {value === 1 ? 'person' : 'personer'}
      </span>
      <button type="button" aria-label="Flere porsjoner" disabled={value >= MAX_SERVINGS} onClick={() => onChange(value + 1)}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  )
}
