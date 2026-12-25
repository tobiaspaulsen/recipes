import { ChevronLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { importFromUrl } from '../lib/importRecipe'

export function NewRecipePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function fetchRecipe(event: FormEvent) {
    event.preventDefault()
    if (busy || !url.trim()) return
    setBusy(true)
    setError(null)
    try {
      const draft = await importFromUrl(url.trim())
      // Replaced so closing the editor goes back to the recipe list, not here.
      navigate('/oppskrifter/ny/skriv', { replace: true, state: { draft } })
    } catch (failed) {
      setError(failed instanceof Error ? failed.message : 'Noe gikk galt. Prøv igjen.')
      setBusy(false)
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
        Lim inn en lenke for å hente ingredienser, fremgangsmåte og bilde. Du kan endre alt før du lagrer.
      </p>

      <form className="add-bar surface" onSubmit={fetchRecipe} noValidate>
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
        <button type="submit" disabled={busy || !url.trim()}>
          {busy ? 'Henter…' : 'Hent'}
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
