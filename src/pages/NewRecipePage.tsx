import { Camera, ChevronLeft } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { importFromPhotos, importFromText, importFromUrl, type RecipeDraft } from '../lib/importRecipe'

type Source = 'link' | 'text' | 'photo' | 'photos'
type Load = (signal: AbortSignal) => Promise<RecipeDraft>

export function NewRecipePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const photoInput = useRef<HTMLInputElement>(null)
  const running = useRef<AbortController>(null)
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<Source | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Otherwise a finished import would open the editor on top of the page you went to.
  useEffect(() => () => running.current?.abort(), [])

  async function openDraft(source: Source, load: Load) {
    if (busy) return
    const { signal } = (running.current = new AbortController())
    setBusy(source)
    setError(null)
    try {
      const draft = await load(signal)
      if (signal.aborted) return
      // Replaced so closing the editor goes back to the recipe list, not here.
      navigate('/oppskrifter/ny/skriv', { replace: true, state: { draft } })
    } catch (failed) {
      if (signal.aborted) return
      setError(failed instanceof Error ? failed.message : 'Noe gikk galt. Prøv igjen.')
      setBusy(null)
    }
  }

  function submit(event: FormEvent, source: Source, load: Load) {
    event.preventDefault()
    openDraft(source, load)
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
        Lim inn en lenke eller tekst, eller bruk opptil tre bilder av en oppskrift. Du kan endre alt før du lagrer.
      </p>

      <form className="add-bar surface" onSubmit={(event) => submit(event, 'link', (signal) => importFromUrl(url.trim(), signal))} noValidate>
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
        <button type="submit" aria-busy={busy === 'link'} disabled={busy !== null || !url.trim()}>
          {busy === 'link' ? 'Henter…' : 'Hent'}
        </button>
      </form>

      <form className="paste-text" onSubmit={(event) => submit(event, 'text', (signal) => importFromText(text, signal))}>
        <textarea
          className="surface"
          aria-label="Tekst med oppskrift"
          placeholder="Eller lim inn teksten her"
          rows={5}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="button-primary" aria-busy={busy === 'text'} disabled={busy !== null || !text.trim()}>
          {busy === 'text' ? 'Leser oppskriften…' : 'Les teksten'}
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="new-recipe-actions">
        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])]
            // Lets the same photo be picked again after an error.
            event.target.value = ''
            if (files.length) openDraft(files.length > 1 ? 'photos' : 'photo', (signal) => importFromPhotos(files, signal))
          }}
        />
        <button
          type="button"
          className="button-secondary"
          aria-busy={busy === 'photo' || busy === 'photos'}
          disabled={busy !== null}
          onClick={() => photoInput.current?.click()}
        >
          <Camera size={20} strokeWidth={1.5} aria-hidden />
          {busy === 'photo' ? 'Leser bildet…' : busy === 'photos' ? 'Leser bildene…' : 'Les fra bilder'}
        </button>
        <Link to="/oppskrifter/ny/skriv" replace className="button-secondary">
          Legg inn manuelt
        </Link>
      </div>
    </div>
  )
}
