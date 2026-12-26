import { CookingPot, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DinnerHeading } from '../components/DinnerHeading'
import { ServingsStepper } from '../components/ServingsStepper'
import { photoUrl } from '../lib/photos'
import { useDinnerPlan, type PlannedDinner } from '../lib/useDinnerPlan'

export function DinnerPlanPage() {
  const { plan, error, setServings, remove, undoRemove } = useDinnerPlan()
  const [removed, setRemoved] = useState<PlannedDinner | null>(null)

  useEffect(() => {
    if (!removed) return
    const timer = setTimeout(() => setRemoved(null), 6000)
    return () => clearTimeout(timer)
  }, [removed])

  return (
    <>
      <DinnerHeading planned={plan?.length ?? 0} />
      {error && <p className="error">{error}</p>}

      {plan?.length === 0 && (
        <div className="empty">
          <h2>Ingen middager planlagt</h2>
          <p>Velg noen dere vil lage de neste dagene.</p>
          <Link to="/middag" replace className="button-primary">
            Se forslag
          </Link>
        </div>
      )}

      {plan && plan.length > 0 && (
        <ul className="plan">
          {plan.map((dinner) => (
            <li key={dinner.id}>
              <Link to={`/oppskrifter/${dinner.recipeId}`} state={{ from: 'plan' }} className="plan-recipe">
                {dinner.recipe.imagePath ? (
                  <img src={photoUrl(dinner.recipe.imagePath, 'small')} alt="" />
                ) : (
                  <div className="photo-fallback" aria-hidden="true">
                    <CookingPot size={24} strokeWidth={1.5} />
                  </div>
                )}
                <div>
                  <h2>{dinner.recipe.title}</h2>
                  {dinner.recipe.minutes !== null && <span className="muted">{dinner.recipe.minutes} min</span>}
                </div>
              </Link>
              <ServingsStepper value={dinner.servings} onChange={(servings) => setServings(dinner, servings)} />
              <button
                type="button"
                className="plan-remove"
                aria-label={`Fjern ${dinner.recipe.title} fra middagsplan`}
                title="Fjern fra middagsplan"
                onClick={() => {
                  remove(dinner)
                  setRemoved(dinner)
                }}
              >
                <X size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {removed && (
        <div className="toast plan-toast surface" role="status">
          <span>Fjernet: {removed.recipe.title}</span>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              undoRemove(removed)
              setRemoved(null)
            }}
          >
            Angre
          </button>
        </div>
      )}
    </>
  )
}
