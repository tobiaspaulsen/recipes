import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { BackLink } from '../components/BackLink'
import { IngredientToggle } from '../components/IngredientList'
import { combineIngredients, type CombinedIngredient } from '../lib/combineIngredients'
import { countDinners, countItems } from '../lib/counts'
import { setJustAdded } from '../lib/justAdded'
import { ingredientAmount, shoppingName } from '../lib/scale'
import { useDinnerPlan, type PlannedDinner } from '../lib/useDinnerPlan'
import { useIngredients } from '../lib/useRecipes'
import { isOnList, useShoppingList } from '../lib/useShoppingList'

export function ShopForDinnersPage() {
  const navigate = useNavigate()
  const fromPlan = (useLocation().state as { from?: string } | null)?.from === 'plan'
  const { plan, error: planError, markShopped } = useDinnerPlan()
  const { items, loading, error: listError, add } = useShoppingList()
  const [toggled, setToggled] = useState<Set<string>>(new Set())
  const [leaving, setLeaving] = useState(false)

  const dinners = plan ?? []
  const isAdded = (dinner: PlannedDinner) => dinner.shoppedAt !== null || isOnList(items, dinner.recipeId)
  const newDinners = dinners.filter((dinner) => !isAdded(dinner))
  const { recipes, error: recipesError } = useIngredients(dinners.map((dinner) => dinner.recipeId))
  const ready = !loading && dinners.length > 0 && dinners.every((dinner) => recipes.has(dinner.recipeId))
  // Combined separately, or the amounts for new dinners would include what is already on the list.
  const newRows = ready ? combineIngredients(newDinners, recipes) : []
  const addedRows = ready
    ? combineIngredients(dinners.filter(isAdded), recipes).map((row) => ({ ...row, key: `lagt til|${row.key}` }))
    : []
  const chosen = [...newRows.filter((row) => !toggled.has(row.key)), ...addedRows.filter((row) => toggled.has(row.key))]

  if (leaving) return null
  if (plan && dinners.length === 0) return <Navigate to="/middag" replace />

  function toggle(key: string) {
    setToggled((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }

  function addChosen() {
    add(chosen.map((row) => ({ name: shoppingName(row, 1, 1), recipeIds: [...new Set(row.dinners.map((dinner) => dinner.recipeId))] })))
    markShopped(dinners.filter((dinner) => !dinner.shoppedAt))
    setJustAdded(chosen.length)
    setLeaving(true)
    if (fromPlan) navigate(-1)
    else navigate('/middag', { replace: true })
  }

  const list = (rows: CombinedIngredient[]) => (
    <ul className="ingredients choose-ingredients shop-ingredients" data-checkable>
      {rows.map((row) => (
        <IngredientToggle
          key={row.key}
          amount={ingredientAmount(row, 1, 1)}
          checked={chosen.includes(row)}
          onToggle={() => toggle(row.key)}
        >
          {row.name}
          {dinners.length > 1 && (
            <span className="item-recipe">{row.dinners.map((dinner) => dinner.recipe.title).join(', ')}</span>
          )}
        </IngredientToggle>
      ))}
    </ul>
  )

  return (
    <>
      <div className="picker-title">
        <div className="recipe-links">
          <BackLink to="/middag" label="Tilbake til middag" inHistory={fromPlan} />
        </div>
        <h1 className="page-title">Handle</h1>
      </div>
      {planError && <p className="error">{planError}</p>}
      {listError && <p className="error">{listError}</p>}
      {recipesError && <p className="error">{recipesError}</p>}

      {ready && (
        <>
          {newDinners.length > 0 && (
            <>
              <p className="page-intro">Til {countDinners(newDinners.length)}</p>
              {list(newRows)}
            </>
          )}
          {addedRows.length > 0 && (
            <>
              <h2 className="section-title">Allerede lagt i handleliste</h2>
              <p className="page-intro">Kryss av det du vil legge til på nytt.</p>
              {list(addedRows)}
            </>
          )}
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
