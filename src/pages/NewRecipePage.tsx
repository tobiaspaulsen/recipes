import { ChevronLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { importFromText, importFromUrl, type RecipeDraft } from '../lib/importRecipe'

export function NewRecipePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<'link' | 'text' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function openDraft(event: FormEvent, source: 'link' | 'text', load: () => Promise<RecipeDraft>) {
    event.preventDefault()
    if (busy) return
    setBusy(source)
    setError(null)
    try {
      const draft = await load()
      // Replaced so closing the editor goes back to the recipe list, not here.
      navigate('/oppskrifter/ny/skriv', { replace: true, state: { draft } })
    } catch (failed) {
      setError(failed instanceof Error ? failed.message : 'Noe gikk galt. Prøv igjen.')
      setBusy(null)
    }
  }

  return (
    <div className="new-recipe">
      <div className="recipe-links">
        <button
          type="button"
          className="float-button surface"
          aria-label="Alle oppskrifter"
          onClick={() => (location.key === 'default' ? navigate('/oppskrifter', { replace: true }) : navigate(-1))}
        >
          <ChevronLeft size={24} aria-hidden />
          <span>Alle oppskrifter</span>
        </button>
      </div>

      <h1 className="page-title">Ny oppskrift</h1>
      <p className="new-recipe-intro">
        Lim inn en lenke for å hente ingredienser, fremgangsmåte og bilde, eller lim inn selve teksten. Du kan endre alt
        før du lagrer.
      </p>

      <form className="add-bar surface" onSubmit={(event) => openDraft(event, 'link', () => importFromUrl(url.trim()))} noValidate>
        <input
          type="url"
          inputMode="url"
          aria-label="Lenke til oppskrift"
          placeholder="Lim inn lenke"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          autoComplete="off"
          enterKeyHint="go"
        />
        <button type="submit" disabled={busy !== null || !url.trim()}>
          {busy === 'link' ? 'Henter…' : 'Hent'}
        </button>
      </form>

      <form className="paste-text" onSubmit={(event) => openDraft(event, 'text', () => importFromText(text))}>
        <textarea
          className="surface"
          aria-label="Tekst med oppskrift"
          placeholder="Eller lim inn teksten her"
          rows={5}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="button-primary" disabled={busy !== null || !text.trim()}>
          {busy === 'text' ? 'Leser oppskriften…' : 'Les teksten'}
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <Link to="/oppskrifter/ny/skriv" replace className="button-secondary">
        Legg inn manuelt
      </Link>
    </div>
  )
}
