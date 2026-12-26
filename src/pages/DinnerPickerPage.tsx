import { ChevronLeft, CookingPot, Plus, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, NavigationType, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { PlanButton } from '../components/PlanButton'
import { RecipeMeta } from '../components/RecipeMeta'
import { pickDinners } from '../lib/dinnerPicker'
import { photoUrl } from '../lib/photos'
import { useDinnerPlan } from '../lib/useDinnerPlan'
import { useRecipes, type RecipeSummary } from '../lib/useRecipes'

// Kept when a recipe is opened, so going back shows the same dinner. Phones swipe, wider screens step.
let lastItems: string[] = []
let lastScroll = 0
let lastIndex = 0
// Recipes on the plan when the page was opened. Ones added since stay, or the cards would move under your finger.
let lastLeftOut: Set<string> | null = null

export function DinnerPickerPage() {
  const { recipes, error } = useRecipes()
  const navigate = useNavigate()
  const fromPlan = (useLocation().state as { from?: string } | null)?.from === 'plan'
  const { plan, error: planError, add, remove } = useDinnerPlan()
  const [items, setItems] = useState(lastItems)
  const [draft, setDraft] = useState('')
  const goingBack = useNavigationType() === NavigationType.Pop
  const [index, setIndex] = useState(goingBack ? lastIndex : 0)
  const [leftOut, setLeftOut] = useState(goingBack ? lastLeftOut : null)
  const cards = useRef<HTMLUListElement>(null)
  if (plan && !leftOut) setLeftOut(new Set(plan.map((dinner) => dinner.recipeId)))
  const all = recipes && pickDinners(recipes, items)
  // Without the plan, everything is suggested rather than nothing.
  const ready = leftOut !== null || planError !== null
  const matches = recipes && ready ? pickDinners(recipes.filter((recipe) => !leftOut?.has(recipe.id)), items) : null
  const current = matches?.[index] ?? matches?.[0]
  const unknown = matches ? items.filter((item) => !matches.some((match) => match.used.includes(item))) : []
  const known = items.filter((item) => !unknown.includes(item))
  const allPlanned = unknown.filter((item) => all?.some((match) => match.used.includes(item)))
  const notFound = unknown.filter((item) => !allPlanned.includes(item))
  const partial = matches !== null && matches.length > 0 && matches[0].used.length < known.length
  const more = partial && all !== null && all[0].used.length > matches[0].used.length ? ' flere' : ''

  useEffect(() => {
    lastLeftOut = leftOut
  }, [leftOut])

  const loaded = matches !== null
  useLayoutEffect(() => {
    if (!goingBack) lastScroll = lastIndex = 0
    if (loaded && cards.current) cards.current.scrollLeft = lastScroll
  }, [loaded, goingBack])

  function show(next: number) {
    lastIndex = next
    setIndex(next)
  }

  function changeItems(next: string[]) {
    lastItems = next
    lastScroll = 0
    show(0)
    setItems(next)
  }

  function addDraft() {
    const added = draft.split(',').map((item) => item.trim().toLocaleLowerCase('nb')).filter(Boolean)
    if (added.length) changeItems([...new Set([...items, ...added])])
    setDraft('')
  }

  function planButton(recipe: RecipeSummary) {
    const planned = plan?.find((dinner) => dinner.recipeId === recipe.id)
    return (
      <PlanButton
        primary
        planned={planned !== undefined}
        disabled={!plan}
        onAdd={() => add(recipe, recipe.servings)}
        onRemove={() => planned && remove(planned)}
      />
    )
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    addDraft()
  }

  // Handled here rather than as a form submit, which makes iOS dismiss the keyboard.
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    addDraft()
  }

  return (
    <div className="picker">
      <div className="picker-header">
        <div className="picker-title">
          <div className="recipe-links">
            <Link
              to="/middag"
              className="float-button surface"
              aria-label="Tilbake til middag"
              onClick={(event) => {
                if (!fromPlan) return
                // Going back in history restores the scroll position.
                event.preventDefault()
                navigate(-1)
              }}
            >
              <ChevronLeft size={22} aria-hidden />
              <span>Tilbake til middag</span>
            </Link>
          </div>
          <h1 className="page-title">Finn middag</h1>
        </div>
        <form className="add-bar surface" onSubmit={submit}>
          <input
            aria-label="Noe dere har eller har lyst på"
            placeholder="Kylling, brokkoli, asiatisk"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            autoComplete="off"
            enterKeyHint="enter"
          />
          <button
            type="submit"
            aria-label="Legg til"
            disabled={!draft.trim()}
            // Tapping a button blurs the input on iOS, which closes the keyboard.
            onPointerDown={(event) => event.preventDefault()}
          >
            <Plus size={20} strokeWidth={2.25} aria-hidden />
          </button>
        </form>
      </div>

      {items.length > 0 && (
        <div className="tag-chips tag-picker picker-items">
          {items.map((item) => (
            <button key={item} type="button" aria-label={`Fjern ${item}`} onClick={() => changeItems(items.filter((i) => i !== item))}>
              <span>
                {item}
                <X size={14} aria-hidden />
              </span>
            </button>
          ))}
        </div>
      )}

      {error && <p className="error">{error}</p>}
      {planError && <p className="error">{planError}</p>}
      {notFound.length > 0 && <p className="tag-status">Ingen middager med {notFound.map((item) => `«${item}»`).join(' eller ')}.</p>}
      {allPlanned.length > 0 && (
        <p className="tag-status">Alle middager med {allPlanned.map((item) => `«${item}»`).join(' eller ')} er allerede i planen.</p>
      )}
      {partial && (
        <p className="tag-status">
          {known.length === 2
            ? `Ingen${more} middager med både «${known[0]}» og «${known[1]}». Her er de med én av dem.`
            : `Ingen${more} middager med alt sammen. Her er de som passer best.`}
        </p>
      )}
      {matches?.length === 0 && items.length === 0 && <p className="tag-status">{all?.length ? 'Alle middagene er allerede i planen.' : 'Ingen middager å foreslå ennå.'}</p>}

      {matches && current && (
        <div className="picker-deck">
          <ul
            // A new search starts from the first card.
            key={items.join()}
            className="picker-cards"
            ref={cards}
          >
            {matches.map(({ recipe, used, missing }, position) => {
              const link = {
                to: `/oppskrifter/${recipe.id}`,
                state: { from: 'suggestions' },
                onClick: () => (lastScroll = cards.current?.scrollLeft ?? 0),
              }
              return (
                <li key={recipe.id} data-current={recipe === current.recipe}>
                  <Link {...link} tabIndex={-1} aria-hidden="true">
                    {recipe.imagePath ? (
                      // The next one is loaded early, or stepping to it would flash an empty photo.
                      <img src={photoUrl(recipe.imagePath, 'full')} alt="" loading={position <= index + 1 ? 'eager' : 'lazy'} />
                    ) : (
                      <div className="photo-fallback">
                        <CookingPot size={40} strokeWidth={1.5} />
                      </div>
                    )}
                  </Link>
                  <div className="picker-text">
                    <h2>
                      <Link {...link}>{recipe.title}</Link>
                    </h2>
                    <RecipeMeta {...recipe} />
                    {items.length > 1 && (
                      <>
                        <p>Treffer {used.join(', ')}</p>
                        <p className="muted">{missing.length > 0 ? `Mangler ${missing.length}: ${missing.join(', ')}` : 'Dere har alt'}</p>
                      </>
                    )}
                  </div>
                  <div className="picker-plan">{planButton(recipe)}</div>
                </li>
              )
            })}
          </ul>
          <div className="picker-actions">
            {planButton(current.recipe)}
            {matches.length > 1 && (
              <div className="picker-steps">
                <button type="button" className="button-secondary" onClick={() => show((index + 1) % matches.length)}>
                  Vis en annen
                </button>
                {index > 0 && (
                  <button type="button" className="button-secondary" onClick={() => show(index - 1)}>
                    Forrige
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
