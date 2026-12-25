import { Plus } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { suggestTags, type RecipeDraft } from '../lib/importRecipe'
import { tagsByUse, useRecipes } from '../lib/useRecipes'

type Props = {
  value: string[]
  onChange: (tags: string[]) => void
  // An imported recipe to suggest tags for.
  imported?: RecipeDraft
}

type Suggestions = 'loading' | 'failed' | string[]

// "Middag rask", "middag-rask" and "middagrask" count as the same tag.
const normalize = (tag: string) => tag.toLocaleLowerCase('nb').replace(/[\s_-]+/g, '')

export function TagPicker({ value, onChange, imported }: Props) {
  const { recipes, error } = useRecipes()
  const [draft, setDraft] = useState('')
  const existing = recipes ? tagsByUse(recipes) : []
  const [suggestions, setSuggestions] = useState<Suggestions>('loading')
  const canSuggest = imported !== undefined && existing.length > 0

  useEffect(() => {
    if (!imported || !canSuggest) return
    const controller = new AbortController()
    suggestTags(imported, existing, controller.signal)
      .then(setSuggestions)
      .catch(() => {
        if (!controller.signal.aborted) setSuggestions('failed')
      })
    return () => controller.abort()
  }, [imported, canSuggest])

  const suggested = Array.isArray(suggestions) ? suggestions : []
  const options = [...existing, ...value.filter((tag) => !existing.includes(tag))]

  const query = normalize(draft)
  const exact = query ? options.find((tag) => normalize(tag) === query) : undefined
  const visible = options.filter((tag) => !suggested.includes(tag)).filter((tag) => value.includes(tag) || normalize(tag).includes(query))

  function toggle(tag: string) {
    onChange(value.includes(tag) ? value.filter((t) => t !== tag) : [...value, tag])
  }

  function addDraft() {
    const tag = draft.trim().replace(/\s+/g, ' ')
    if (!tag) return
    if (exact) {
      if (!value.includes(exact)) onChange([...value, exact])
    } else {
      onChange([...value, tag])
    }
    setDraft('')
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    // Otherwise Enter submits the whole recipe form.
    event.preventDefault()
    addDraft()
  }

  const chip = (tag: string) => (
    <button key={tag} type="button" aria-pressed={value.includes(tag)} onClick={() => toggle(tag)}>
      <span>{tag}</span>
    </button>
  )

  return (
    <div className="field">
      <label htmlFor="tags">Tagger</label>
      <input
        id="tags"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Søk eller legg til tagg"
        autoComplete="off"
        enterKeyHint="done"
      />
      {error && <p className="tag-status">{recipes ? 'Taggene kan være utdaterte.' : 'Fikk ikke hentet taggene dine.'}</p>}
      {canSuggest && (
        <p className="tag-status">
          {suggestions === 'loading'
            ? 'Claude ser etter tagger som passer…'
            : suggestions === 'failed'
              ? 'Fikk ikke hentet forslag til tagger. Velg selv under.'
              : suggested.length > 0
                ? 'Claude foreslår, trykk for å legge til:'
                : 'Claude fant ingen av taggene dine som passer.'}
        </p>
      )}
      {suggested.length > 0 && (
        <>
          <div className="tag-chips tag-picker" role="group" aria-label="Foreslåtte tagger">
            {suggested.map(chip)}
          </div>
          {visible.length > 0 && <p className="tag-status">Andre tagger:</p>}
        </>
      )}
      <div className="tag-chips tag-picker" role="group" aria-label="Velg tagger">
        {visible.map(chip)}
        {query && !exact && (
          <button type="button" className="tag-new" onClick={addDraft}>
            <span>
              <Plus size={14} aria-hidden />
              {draft.trim()}
            </span>
          </button>
        )}
      </div>
    </div>
  )
}
