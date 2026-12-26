import { ChevronLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

type Props = { to: string; label: string; inHistory: boolean }

export function BackLink({ to, label, inHistory }: Props) {
  const navigate = useNavigate()
  return (
    <Link
      to={to}
      className="float-button surface"
      aria-label={label}
      onClick={(event) => {
        if (!inHistory) return
        // Going back in history restores the scroll position.
        event.preventDefault()
        navigate(-1)
      }}
    >
      <ChevronLeft size={22} aria-hidden />
      <span>{label}</span>
    </Link>
  )
}
