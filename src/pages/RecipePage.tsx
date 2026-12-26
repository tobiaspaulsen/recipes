import { ChevronLeft, CookingPot, Pencil } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { IngredientList } from '../components/IngredientList'
import { PlanButton } from '../components/PlanButton'
import { RecipeMeta } from '../components/RecipeMeta'
import { ServingsStepper } from '../components/ServingsStepper'
import { siteName } from '../lib/importRecipe'
import { photoUrl } from '../lib/photos'
import { formatServings, shoppingName } from '../lib/scale'
import { bySection } from '../lib/sections'
import { useDinnerPlan } from '../lib/useDinnerPlan'
import { useRecipe } from '../lib/useRecipes'
import { useShoppingList } from '../lib/useShoppingList'

const BACK = {
  suggestions: { to: '/middag', label: 'Tilbake til forslagene' },
  plan: { to: '/middag/plan', label: 'Tilbake til planen' },
}

const countText = (count: number) => `${count} ${count === 1 ? 'vare' : 'varer'}`

// Survives leaving the page, so closing cooking mode comes back to the same servings.
const servingsByRecipe = new Map<string, number>()

export function RecipePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: keyof typeof BACK } | null)?.from
  const back = from ? BACK[from] : { to: '/oppskrifter', label: 'Alle oppskrifter' }
  const { recipe, error } = useRecipe(id)
  const { add: addToList } = useShoppingList()
  const { plan, error: planError, add, setServings: setPlannedServings, remove } = useDinnerPlan()
  const [chosenServings, setChosenServings] = useState<number | undefined>(() => servingsByRecipe.get(id))
  const [selecting, setSelecting] = useState(false)
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const [added, setAdded] = useState<number | null>(null)
  const ingredientsRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (added === null) return
    const timer = setTimeout(() => setAdded(null), 6000)
    return () => clearTimeout(timer)
  }, [added])

  if (recipe === null) return <Navigate to="/oppskrifter" replace />

  const backLink = (
    <Link
      to={back.to}
      className="float-button surface"
      aria-label={back.label}
      onClick={(event) => {
        if (!from) return
        // Going back in history restores the scroll position.
        event.preventDefault()
        navigate(-1)
      }}
    >
      <ChevronLeft size={22} aria-hidden />
      <span>{back.label}</span>
    </Link>
  )

  if (!recipe) {
    return (
      <article>
        <div className="recipe-links">{backLink}</div>
        {error && <p className="error recipe-error">{error}</p>}
      </article>
    )
  }

  const planned = plan?.find((dinner) => dinner.recipeId === recipe.id)
  const servings = planned?.servings ?? chosenServings ?? recipe.servings
  const chosen = recipe.ingredients.filter((ingredient) => !skipped.has(ingredient.id))

  function rememberServings(next: number) {
    servingsByRecipe.set(id, next)
    setChosenServings(next)
  }

  function setServings(next: number) {
    if (planned) setPlannedServings(planned, next)
    else rememberServings(next)
  }

  function startSelecting() {
    setSkipped(new Set())
    setAdded(null)
    setSelecting(true)
    ingredientsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function toggleIngredient(ingredientId: string) {
    setSkipped((prev) => {
      const next = new Set(prev)
      if (!next.delete(ingredientId)) next.add(ingredientId)
      return next
    })
  }

  function addChosen() {
    if (!recipe) return
    const names = chosen.map((ingredient) => shoppingName(ingredient, recipe.servings, servings))
    addToList(names, recipe.id)
    setSelecting(false)
    setAdded(names.length)
  }

  return (
    <article>
      <div className="recipe-head">
        <div className="recipe-links">
          {backLink}
          <Link to={`/oppskrifter/${recipe.id}/rediger`} className="float-button float-button-right surface" aria-label="Endre oppskrift">
            <Pencil size={19} aria-hidden />
            <span>Endre</span>
          </Link>
        </div>

        {recipe.imagePath ? (
          <div className="recipe-photo">
            <img src={photoUrl(recipe.imagePath, 'full')} alt="" />
          </div>
        ) : (
          <div className="photo-fallback recipe-photo" aria-hidden="true">
            <CookingPot size={48} strokeWidth={1.5} />
          </div>
        )}

        <div className="recipe-intro">
          <h1 className="page-title">{recipe.title}</h1>
          <RecipeMeta {...recipe} />

          <PlanButton
            planned={planned !== undefined}
            disabled={!plan}
            onAdd={() => add(recipe, servings)}
            onRemove={() => {
              if (!planned) return
              rememberServings(planned.servings)
              remove(planned)
            }}
          />
          {planError && <p className="error">{planError}</p>}

          <div className="recipe-actions">
            <div className="dock" data-selecting={selecting || undefined}>
              <div className="action-bar">
                {selecting ? (
                  <>
                    <button type="button" className="button-primary" disabled={chosen.length === 0} onClick={addChosen}>
                      Legg til {countText(chosen.length)}
                    </button>
                    <button type="button" className="button-secondary" onClick={() => setSelecting(false)}>
                      Avbryt
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="button-primary" onClick={startSelecting}>
                      Legg i handleliste
                    </button>
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => navigate(`/oppskrifter/${recipe.id}/lag?porsjoner=${servings}`)}
                    >
                      Start matlaging
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="recipe-body">
        <section className="recipe-ingredients">
          <div className="ingredients-head">
            <h2 className="section-title" ref={ingredientsRef}>
              Ingredienser
            </h2>
            <ServingsStepper value={servings} onChange={setServings} />
          </div>
          {servings !== recipe.servings && (
            <p className="servings-note">
              Regnet om fra {formatServings(recipe.servings)}
            </p>
          )}
          <IngredientList
            className="choose-ingredients"
            ingredients={recipe.ingredients}
            fromServings={recipe.servings}
            toServings={servings}
            checkable={
              selecting ? { isChecked: (ingredientId) => !skipped.has(ingredientId), onToggle: toggleIngredient } : undefined
            }
          />
        </section>

        <section>
          <h2 className="section-title">Fremgangsmåte</h2>
          {bySection(recipe.steps).map((part, partIndex) => (
            <Fragment key={partIndex}>
              {part.section && <h3 className="part-title">{part.section}</h3>}
              <ol className="steps">
                {part.items.map((step) => (
                  <li key={step.id}>
                    <span className="step-number">{recipe.steps.indexOf(step) + 1}</span>
                    <span>{step.text}</span>
                  </li>
                ))}
              </ol>
            </Fragment>
          ))}

          {recipe.notes && (
            <>
              <h2 className="section-title">Notater</h2>
              <p className="recipe-notes">{recipe.notes}</p>
            </>
          )}

          {recipe.sourceUrl && (
            <p className="recipe-source">
              Kilde:{' '}
              <a href={recipe.sourceUrl} target="_blank" rel="noreferrer">
                {siteName(recipe.sourceUrl)}
              </a>
            </p>
          )}
        </section>
      </div>

      {added !== null && (
        <div className="toast surface" role="status">
          <span>La til {countText(added)}</span>
          <Link to="/" className="text-button">
            Se listen
          </Link>
        </div>
      )}
    </article>
  )
}
