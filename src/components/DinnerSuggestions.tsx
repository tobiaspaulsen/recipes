import { CookingPot, ListPlus, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { photoUrl } from '../lib/photos'
import { shoppingName } from '../lib/scale'
import { useDinnerSuggestions, type SuggestedRecipe } from '../lib/useDinnerSuggestions'
import { useRecipe } from '../lib/useRecipes'
import { IngredientList } from './IngredientList'

type Props = {
  onAdd: (names: string[], recipeId: string) => void
  onDismissed: (title: string, undo: () => void) => void
}

export function DinnerSuggestions({ onAdd, onDismissed }: Props) {
  const { suggestions, userId, suggest, withdraw } = useDinnerSuggestions()
  if (!suggestions) return null

  return suggestions.map((suggestion) => (
    <SuggestionCard
      key={suggestion.id}
      recipeId={suggestion.recipeId}
      summary={suggestion.recipe}
      own={suggestion.suggestedBy === userId}
      onDismiss={() => {
        withdraw(suggestion.recipeId)
        onDismissed(suggestion.recipe.title, () => suggest(suggestion.recipeId))
      }}
      onAdd={(names) => {
        onAdd(names, suggestion.recipeId)
        withdraw(suggestion.recipeId)
      }}
    />
  ))
}

type CardProps = {
  recipeId: string
  summary: SuggestedRecipe
  own: boolean
  onDismiss: () => void
  onAdd: (names: string[]) => void
}

function SuggestionCard({ recipeId, summary, own, onDismiss, onAdd }: CardProps) {
  const { recipe } = useRecipe(recipeId)
  const [picking, setPicking] = useState(false)
  const [unticked, setUnticked] = useState<Set<string>>(new Set())
  const chosen = recipe ? recipe.ingredients.filter((ingredient) => !unticked.has(ingredient.id)) : []
  const labelId = `dinner-${recipeId}`

  function toggle(id: string) {
    setUnticked((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  function addChosen() {
    if (recipe) onAdd(chosen.map((ingredient) => shoppingName(ingredient, recipe.servings, recipe.servings)))
  }

  return (
    <section className="dinner" aria-labelledby={labelId}>
      <div className="dinner-row">
        <Link to={`/oppskrifter/${recipeId}`} className="dinner-recipe">
          {summary.imagePath ? (
            <img src={photoUrl(summary.imagePath, 'small')} alt="" />
          ) : (
            <div className="photo-fallback" aria-hidden="true">
              <CookingPot size={24} strokeWidth={1.5} />
            </div>
          )}
          <div>
            <h2 className="dinner-label" id={labelId}>
              {own ? 'Ditt forslag til middag' : 'Forslag til middag'}
            </h2>
            <span className="dinner-title">{summary.title}</span>
            {summary.minutes !== null && <span className="dinner-time">{summary.minutes} min</span>}
          </div>
        </Link>
        {!picking && (
          <>
            <button
              type="button"
              className="dinner-add surface"
              aria-label={`Legg ${summary.title} i handleliste`}
              title="Legg i handleliste"
              disabled={!recipe || recipe.ingredients.length === 0}
              onClick={() => {
                setUnticked(new Set())
                setPicking(true)
              }}
            >
              <ListPlus size={20} aria-hidden />
            </button>
            <button
              type="button"
              className="dinner-skip"
              aria-label={own ? 'Trekk tilbake forslaget' : 'Avvis forslaget'}
              onClick={onDismiss}
            >
              <X size={18} aria-hidden />
            </button>
          </>
        )}
      </div>

      {picking && recipe && (
        <>
          <p className="dinner-servings">
            Til {recipe.servings} {recipe.servings === 1 ? 'person' : 'personer'}
          </p>
          <IngredientList
            className="choose-ingredients"
            ingredients={recipe.ingredients}
            fromServings={recipe.servings}
            toServings={recipe.servings}
            checkable={{
              isChecked: (id) => !unticked.has(id),
              onToggle: toggle,
            }}
          />
          <div className="dinner-actions">
            <button type="button" className="button-primary" disabled={chosen.length === 0} onClick={addChosen}>
              Legg til {chosen.length} {chosen.length === 1 ? 'vare' : 'varer'}
            </button>
            <button type="button" className="button-secondary" onClick={() => setPicking(false)}>
              Avbryt
            </button>
          </div>
        </>
      )}
    </section>
  )
}
