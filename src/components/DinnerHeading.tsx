import { NavLink } from 'react-router-dom'

export function DinnerHeading({ planned }: { planned: number }) {
  return (
    <div className="dinner-heading">
      <h1 className="page-title">Middag</h1>
      <nav className="dinner-switch surface" aria-label="Middag">
        <NavLink to="/middag" end replace>
          Forslag
        </NavLink>
        <NavLink to="/middag/plan" replace>
          Planlagt{planned > 0 && ` ${planned}`}
        </NavLink>
      </nav>
    </div>
  )
}
