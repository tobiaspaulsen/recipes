import { Utensils, X } from 'lucide-react'

type Props = { planned: boolean; disabled: boolean; primary?: boolean; onAdd: () => void; onRemove: () => void }

export function PlanButton({ planned, disabled, primary, onAdd, onRemove }: Props) {
  if (planned) {
    return (
      <button type="button" className="plan-button" data-planned onClick={onRemove}>
        <X size={18} aria-hidden />
        Fjern fra middagsplan
      </button>
    )
  }
  return (
    <button type="button" className={primary ? 'button-primary' : 'plan-button'} disabled={disabled} onClick={onAdd}>
      {!primary && <Utensils size={18} aria-hidden />}
      Legg i middagsplan
    </button>
  )
}
