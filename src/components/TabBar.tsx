import { BookOpen, List, SlidersHorizontal, Utensils } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const iconProps = { size: 22, strokeWidth: 1.75, 'aria-hidden': true } as const

export function TabBar() {
  return (
    <nav className="tabbar" aria-label="Hovedmeny">
      <NavLink to="/" end>
        <List {...iconProps} />
        Handleliste
      </NavLink>
      <NavLink to="/middag">
        <Utensils {...iconProps} />
        Middag
      </NavLink>
      <NavLink to="/oppskrifter">
        <BookOpen {...iconProps} />
        Oppskrifter
      </NavLink>
      <NavLink to="/innstillinger">
        <SlidersHorizontal {...iconProps} />
        Innstillinger
      </NavLink>
    </nav>
  )
}
