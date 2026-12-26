import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { BackLink } from '../components/BackLink'
import { IngredientToggle } from '../components/IngredientList'
import { combineIngredients } from '../lib/combineIngredients'
import { countDinners, countItems } from '../lib/counts'
import { ingredientAmount, shoppingName } from '../lib/scale'
import { useDinnerPlan } from '../lib/useDinnerPlan'
import { useIngredients } from '../lib/useRecipes'
import { useShoppingList } from '../lib/useShoppingList'

export function ShopForDinnersPage() {
  const fromPlan = (useLocation().state as { from?: string } | null)?.from === 'plan'
  const { plan, error: planError, markShopped } = useDinnerPlan()
  const { add } = useShoppingList()
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const [added, setAdded] = useState<number | null>(null)

  const dinners = plan?.filter((dinner) => !dinner.shoppedAt) ?? []
  const { recipes, error: recipesError } = useIngredients(dinners.map((dinner) => dinner.recipeId))
  const ready = dinners.length > 0 && dinners.every((dinner) => recipes.has(dinner.recipeId))
  const rows = ready ? combineIngredients(dinners, recipes) : []
  const chosen = rows.filter((row) => !skipped.has(row.key))

  if (plan?.length === 0) return <Navigate to="/middag" replace />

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
    setAdded(chosen.length)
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

      {plan && dinners.length === 0 && (
        <div className="empty">
          <h2 className="plain-heading">{added === null ? 'Alle middagene er lagt i handlelisten' : `La til ${countItems(added)}`}</h2>
          <Link to="/" className="button-primary">
            Se listen
          </Link>
        </div>
      )}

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
