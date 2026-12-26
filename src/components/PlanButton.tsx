import { Utensils, X } from 'lucide-react'

type Props = { planned: boolean; disabled: boolean; primary?: boolean; onAdd: () => void; onRemove: () => void }

export function PlanButton({ planned, disabled, primary, onAdd, onRemove }: Props) {
  return (
    <button
      type="button"
      className={primary ? 'button-primary' : 'plan-button'}
      data-planned={planned || undefined}
      disabled={disabled}
      onClick={planned ? onRemove : onAdd}
    >
      {planned ? <X size={18} aria-hidden /> : !primary && <Utensils size={18} aria-hidden />}
      {planned ? 'Fjern fra plan' : 'Legg i plan'}
    </button>
  )
}
