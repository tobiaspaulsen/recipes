import { CookingPot, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ServingsStepper } from '../components/ServingsStepper'
import { countItems } from '../lib/counts'
import { justAdded, setJustAdded } from '../lib/justAdded'
import { photoUrl } from '../lib/photos'
import { useDinnerPlan, type PlannedDinner } from '../lib/useDinnerPlan'
import { isOnList, useShoppingList } from '../lib/useShoppingList'

export function DinnerPlanPage() {
  const { plan, error, setServings, remove, undoRemove } = useDinnerPlan()
  const { items, error: listError } = useShoppingList()
  const [removed, setRemoved] = useState<PlannedDinner | null>(null)
  const [added, setAdded] = useState(justAdded)

  useEffect(() => {
    setJustAdded(null)
    const timer = setTimeout(() => setAdded(null), 6000)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!removed) return
    const timer = setTimeout(() => setRemoved(null), 6000)
    return () => clearTimeout(timer)
  }, [removed])

  const isAdded = (dinner: PlannedDinner) => dinner.shoppedAt !== null || isOnList(items, dinner.recipeId)
  const hasNew = plan?.some((dinner) => !isAdded(dinner))
  const findDinner = (
    <Link to="/middag/finn" state={{ from: 'plan' }} className={hasNew ? 'button-secondary' : 'button-primary'}>
      Finn middag
    </Link>
  )

  return (
    <>
      <div className="page-header plan-header">
        <h1 className="page-title">Middag</h1>
        {plan && (
          <>
            {plan.length > 0 && <span className="muted">{plan.length} planlagt</span>}
            <div className="dock">
              <div className="action-bar">
                {plan.length > 0 && (
                  <Link to="/middag/handle" state={{ from: 'plan' }} className={hasNew ? 'button-primary' : 'button-secondary'}>
                    Legg i handleliste
                  </Link>
                )}
                {findDinner}
              </div>
            </div>
          </>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {listError && <p className="error">{listError}</p>}

      {plan?.length === 0 && <p className="page-intro">Ingen middager planlagt</p>}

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
                  <span className="muted">
                    {[dinner.recipe.minutes !== null && `${dinner.recipe.minutes} min`, isAdded(dinner) && 'Lagt i handleliste']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
              </Link>
              <ServingsStepper value={dinner.servings} onChange={(servings) => setServings(dinner, servings)} />
              <button
                type="button"
                className="plan-remove"
                aria-label={`Fjern ${dinner.recipe.title} fra plan`}
                title="Fjern fra plan"
                onClick={() => {
                  remove(dinner)
                  setRemoved(dinner)
                  setAdded(null)
                }}
              >
                <X size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {added !== null && !listError && (
        <div className="toast surface" role="status">
          <span>La til {countItems(added)}</span>
          <Link to="/" className="text-button">
            Se listen
          </Link>
        </div>
      )}

      {removed && (
        <div className="toast surface" role="status">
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
