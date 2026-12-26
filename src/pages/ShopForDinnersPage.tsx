import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { BackLink } from '../components/BackLink'
import { IngredientToggle } from '../components/IngredientList'
import { combineIngredients } from '../lib/combineIngredients'
import { countDinners, countItems } from '../lib/counts'
import { setJustAdded } from '../lib/justAdded'
import { ingredientAmount, shoppingName } from '../lib/scale'
import { useDinnerPlan } from '../lib/useDinnerPlan'
import { useIngredients } from '../lib/useRecipes'
import { useShoppingList } from '../lib/useShoppingList'

export function ShopForDinnersPage() {
  const navigate = useNavigate()
  const fromPlan = (useLocation().state as { from?: string } | null)?.from === 'plan'
  const { plan, error: planError, markShopped } = useDinnerPlan()
  const { add } = useShoppingList()
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const [leaving, setLeaving] = useState(false)

  const dinners = plan?.filter((dinner) => !dinner.shoppedAt) ?? []
  const { recipes, error: recipesError } = useIngredients(dinners.map((dinner) => dinner.recipeId))
  const ready = dinners.length > 0 && dinners.every((dinner) => recipes.has(dinner.recipeId))
  const rows = ready ? combineIngredients(dinners, recipes) : []
  const chosen = rows.filter((row) => !skipped.has(row.key))

  if (leaving) return null
  if (plan && dinners.length === 0) return <Navigate to="/middag" replace />

  function toggle(key: string) {
    setSkipped((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }

  function addChosen() {
    // An item can only point to one recipe, so those for several dinners have none.
    add(chosen.map((row) => ({ name: shoppingName(row, 1, 1), recipeId: row.dinners.length === 1 ? row.dinners[0].recipeId : null })))
    markShopped(dinners)
    setJustAdded(chosen.length)
    setLeaving(true)
    if (fromPlan) navigate(-1)
    else navigate('/middag', { replace: true })
  }

  return (
    <>
      <div className="picker-title">
        <div className="recipe-links">
          <BackLink to="/middag" label="Tilbake til middag" inHistory={fromPlan} />
        </div>
        <h1 className="page-title">Handle</h1>
      </div>
      {planError && <p className="error">{planError}</p>}
      {recipesError && <p className="error">{recipesError}</p>}

      {ready && (
        <>
          <p className="shop-intro">Til {countDinners(dinners.length)}. Fjern haken på det dere har.</p>
          <ul className="ingredients choose-ingredients shop-ingredients" data-checkable>
            {rows.map((row) => (
              <IngredientToggle
                key={row.key}
                amount={ingredientAmount(row, 1, 1)}
                checked={!skipped.has(row.key)}
                onToggle={() => toggle(row.key)}
              >
                {row.name}
                {dinners.length > 1 && (
                  <span className="item-recipe">{row.dinners.map((dinner) => dinner.recipe.title).join(', ')}</span>
                )}
              </IngredientToggle>
            ))}
          </ul>
          <div className="dock" data-selecting>
            <div className="action-bar">
              <button type="button" className="button-primary" disabled={chosen.length === 0} onClick={addChosen}>
                Legg til {countItems(chosen.length)}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
