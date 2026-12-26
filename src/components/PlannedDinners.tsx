import { ChevronRight, CookingPot } from 'lucide-react'
import { Link } from 'react-router-dom'
import { countDinners } from '../lib/counts'
import { photoUrl } from '../lib/photos'
import type { PlannedDinner } from '../lib/useDinnerPlan'

export function PlannedDinners({ plan }: { plan: PlannedDinner[] }) {
  return (
    <Link to="/middag" className="planned">
      <div className="planned-photos" aria-hidden="true">
        {plan.slice(0, 3).map(({ id, recipe }) =>
          recipe.imagePath ? (
            <img key={id} src={photoUrl(recipe.imagePath, 'small')} alt="" />
          ) : (
            <div key={id} className="photo-fallback">
              <CookingPot size={22} strokeWidth={1.5} />
            </div>
          ),
        )}
      </div>
      <div className="planned-text">
        <h2>
          {countDinners(plan.length)} planlagt
        </h2>
        <p>{plan.map(({ recipe }) => recipe.title).join(', ')}</p>
      </div>
      <ChevronRight size={20} aria-hidden />
    </Link>
  )
}
