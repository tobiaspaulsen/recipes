import { CookingPot, Plus, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { RecipeMeta } from '../components/RecipeMeta'
import { pickDinners } from '../lib/dinnerPicker'
import { photoUrl } from '../lib/photos'
import { useRecipes } from '../lib/useRecipes'

// Kept between visits, so going back from a recipe shows the same card.
let lastItems: string[] = []
let lastOpened: string | null = null

function revealLastOpened(row: HTMLUListElement | null) {
  const card = lastOpened && row?.querySelector<HTMLElement>(`[data-id="${lastOpened}"]`)
  if (row && card) row.scrollLeft = card.offsetLeft - row.offsetLeft - 24
}

export function DinnerPickerPage() {
  const { recipes, error } = useRecipes()
  const [items, setItems] = useState(lastItems)
  const [draft, setDraft] = useState('')
  const cards = useRef<HTMLUListElement>(null)
  const matches = recipes && pickDinners(recipes, items)
  const unknown = matches ? items.filter((item) => !matches.some((match) => match.used.includes(item))) : []

  const loaded = recipes !== null
  useLayoutEffect(() => {
    if (loaded) revealLastOpened(cards.current)
  }, [loaded])

  function changeItems(next: string[]) {
    lastItems = next
    lastOpened = null
    setItems(next)
  }

  function addDraft() {
    const added = draft.split(',').map((item) => item.trim().toLocaleLowerCase('nb')).filter(Boolean)
    if (added.length) changeItems([...new Set([...items, ...added])])
    setDraft('')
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
        <h1 className="page-title">Middag</h1>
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
      {unknown.length > 0 && <p className="tag-status">Ingen middager med {unknown.map((item) => `«${item}»`).join(' eller ')}.</p>}
      {matches?.length === 0 && items.length === 0 && <p className="tag-status">Ingen middager å foreslå ennå.</p>}

      {matches && matches.length > 0 && (
        <ul
          // A new search starts from the first card.
          key={items.join()}
          className="picker-cards"
          ref={cards}
        >
          {matches.map(({ recipe, used, missing }) => (
            <li key={recipe.id} data-id={recipe.id}>
              <Link to={`/oppskrifter/${recipe.id}`} state={{ fromDinner: true }} onClick={() => (lastOpened = recipe.id)}>
                {recipe.imagePath ? (
                  <img src={photoUrl(recipe.imagePath, 'full')} alt="" loading="lazy" />
                ) : (
                  <div className="photo-fallback" aria-hidden="true">
                    <CookingPot size={40} strokeWidth={1.5} />
                  </div>
                )}
                <span className="picker-title">{recipe.title}</span>
                <RecipeMeta {...recipe} />
                {items.length > 1 && (
                  <>
                    <span className="picker-used">Treffer {used.join(', ')}</span>
                    <span className="picker-missing">
                      {missing.length > 0 ? `Mangler ${missing.length}: ${missing.join(', ')}` : 'Dere har alt'}
                    </span>
                  </>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
