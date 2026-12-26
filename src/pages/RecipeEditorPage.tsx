import { Camera, GripVertical, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useConfirm } from '../components/ConfirmDialog'
import { ServingsStepper } from '../components/ServingsStepper'
import { TagPicker } from '../components/TagPicker'
import { importImage, siteName, type RecipeDraft } from '../lib/importRecipe'
import { isHeading, newHeading, withHeadingRows, withSections, type HeadingRow } from '../lib/sections'
import { useFlip } from '../lib/motion'
import { photoUrl, preparePhoto, removePhoto, uploadPhoto, type PreparedPhoto } from '../lib/photos'
import { amountText, parseAmount, UNITS } from '../lib/scale'
import { useDragSort } from '../lib/useDragSort'
import { createRecipe, deleteRecipe, updateRecipe, useRecipe, type Recipe } from '../lib/useRecipes'

type IngredientDraft = {
  key: string
  id?: string
  quantity: string
  unit: string
  name: string
  note: string
  translatedFrom?: string | null
  unsure?: string | null
}
type StepDraft = { key: string; id?: string; text: string; unsure?: string | null }
type PhotoDraft = { kind: 'saved'; path: string } | { kind: 'new'; photo: PreparedPhoto } | null

const newIngredient = (): IngredientDraft => ({
  key: crypto.randomUUID(),
  quantity: '',
  unit: '',
  name: '',
  note: '',
})
const newStep = (text = ''): StepDraft => ({ key: crypto.randomUUID(), text })

function parseMinutes(text: string) {
  const value = text.trim()
  if (!value) return null
  return /^\d+$/.test(value) ? Number(value) : undefined
}

function moved<T extends { key: string }>(list: T[], key: string, count: number, delta: number) {
  const index = list.findIndex((item) => item.key === key)
  if (index < 0 || index + delta < 0 || index + count + delta > list.length) return list
  const next = [...list]
  const items = next.splice(index, count)
  next.splice(index + delta, 0, ...items)
  return next
}

function growToFit(element: HTMLTextAreaElement | null) {
  // The CSS does it where supported, and also follows font loading and window resizing.
  if (CSS.supports('field-sizing', 'content')) return
  if (!element) return
  element.style.height = 'auto'
  element.style.height = `${element.scrollHeight}px`
}

// "2 x 400 g tomater" and the like, which the import leaves whole in the name.
const hasUnreadAmount = (ingredient: IngredientDraft) => !ingredient.quantity.trim() && /[\d⅛¼½¾⅓⅔]/.test(ingredient.name)

const isEnterInInput = (event: KeyboardEvent) =>
  event.key === 'Enter' && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement && event.target.type !== 'file'

// Enter in a field would otherwise save the recipe and close the editor.
function keepOpenOnEnter(event: KeyboardEvent) {
  if (isEnterInInput(event)) event.preventDefault()
}

export function RecipeEditorPage() {
  const { id } = useParams()
  return id ? <EditRecipe id={id} /> : <RecipeForm />
}

function EditRecipe({ id }: { id: string }) {
  const navigate = useNavigate()
  const { recipe, error } = useRecipe(id)

  if (recipe === null) return <Navigate to="/oppskrifter" replace />
  if (!recipe) {
    return (
      <div>
        <button type="button" className="float-button surface" aria-label="Avbryt" onClick={() => navigate(-1)}>
          <X size={22} aria-hidden />
        </button>
        {error && <p className="error recipe-error">{error}</p>}
      </div>
    )
  }
  return <RecipeForm key={id} recipe={recipe} />
}

function RecipeForm({ recipe }: { recipe?: Recipe }) {
  const navigate = useNavigate()
  const location = useLocation()
  const draft = recipe ? undefined : (location.state as { draft?: RecipeDraft } | null)?.draft
  const sourceUrl = recipe?.sourceUrl ?? draft?.sourceUrl ?? null
  const [title, setTitle] = useState(recipe?.title ?? draft?.title ?? '')
  const [servings, setServings] = useState(recipe?.servings ?? draft?.servings ?? null)
  const [prep, setPrep] = useState((recipe ?? draft)?.prepMinutes?.toString() ?? '')
  const [cook, setCook] = useState((recipe ?? draft)?.cookMinutes?.toString() ?? '')
  const [tags, setTags] = useState<string[]>(recipe?.tags ?? [])
  const [notes, setNotes] = useState(recipe?.notes ?? '')
  const [ingredients, setIngredients] = useState<(IngredientDraft | HeadingRow)[]>(() =>
    recipe?.ingredients.length
      ? withHeadingRows(
          recipe.ingredients.map((i) => ({
            key: i.id,
            id: i.id,
            quantity: amountText(i),
            unit: i.unit ?? '',
            name: i.name,
            note: i.note ?? '',
            section: i.section,
          })),
        )
      : draft?.ingredients.length
        ? withHeadingRows(draft.ingredients.map((ingredient) => ({ ...newIngredient(), ...ingredient })))
        : [newIngredient(), newIngredient(), newIngredient()],
  )
  const [steps, setSteps] = useState<(StepDraft | HeadingRow)[]>(() =>
    recipe?.steps.length
      ? withHeadingRows(recipe.steps.map((s) => ({ key: s.id, id: s.id, text: s.text, section: s.section })))
      : draft?.steps.length
        ? withHeadingRows(draft.steps.map(({ text, ...rest }) => ({ ...newStep(text), ...rest })))
        : [newStep(), newStep()],
  )
  const [photo, setPhoto] = useState<PhotoDraft>(recipe?.imagePath ? { kind: 'saved', path: recipe.imagePath } : null)
  const [readingPhoto, setReadingPhoto] = useState(Boolean(draft?.imageUrl))
  const [photoFailed, setPhotoFailed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  const ingredientsRef = useRef<HTMLUListElement>(null)
  const focusKey = useRef<string | null>(null)
  const stepsRef = useRef<HTMLOListElement>(null)
  // False during the first layout pass, so the rows don't all fade in when the form opens.
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
  }, [])
  useFlip(ingredientsRef, mounted.current)
  const ingredientHandle = useDragSort(ingredientsRef, (...move) => setIngredients((prev) => moved(prev, ...move)))

  useEffect(() => {
    if (!focusKey.current) return
    const field = `[data-flip-id='${focusKey.current}'] :is(input, textarea)`
    for (const list of [ingredientsRef, stepsRef]) list.current?.querySelector<HTMLElement>(field)?.focus()
    focusKey.current = null
  }, [ingredients, steps])

  useFlip(stepsRef, mounted.current)
  const stepHandle = useDragSort(stepsRef, (...move) => setSteps((prev) => moved(prev, ...move)))

  const importedImageUrl = draft?.imageUrl
  useEffect(() => {
    if (!importedImageUrl) return
    const controller = new AbortController()
    // Saving waits for the photo, so a slow site must not hold it up for long.
    const timeout = setTimeout(() => controller.abort(), 15_000)
    let left = false
    importImage(importedImageUrl, controller.signal)
      .then(preparePhoto)
      .then((prepared) => {
        // Keeps a photo picked while this one was loading.
        if (!left) setPhoto((current) => current ?? { kind: 'new', photo: prepared })
      })
      // The photo is a bonus; the recipe can be saved without it.
      .catch(() => {
        if (!left) setPhotoFailed(true)
      })
      .finally(() => {
        clearTimeout(timeout)
        if (!left) setReadingPhoto(false)
      })
    return () => {
      left = true
      controller.abort()
    }
  }, [importedImageUrl])

  const photoSrc = photo?.kind === 'new' ? photo.photo.preview : photo ? photoUrl(photo.path, 'small') : null
  const snapshot = JSON.stringify([title, servings, prep, cook, tags, notes, ingredients, steps, photo])
  // An imported draft counts as unsaved work from the start.
  const initialSnapshot = useRef(draft ? '' : snapshot)
  const dirty = snapshot !== initialSnapshot.current

  const unreadAmounts = draft ? ingredients.filter((i) => !isHeading(i) && hasUnreadAmount(i)).length : 0
  const translated = ingredients.some((row) => !isHeading(row) && row.translatedFrom)
  const unsureCount = [...ingredients, ...steps].filter((row) => !isHeading(row) && row.unsure).length
  const problems = draft
    ? [
        draft.cleanUpFailed && 'Claude fikk ikke ryddet i oppskriften. Ingredienser og steg står slik siden skrev dem.',
        servings === null && 'Fant ikke hvor mange mengdene gjelder for.',
        draft.ingredients.length === 0 && 'Fant ingen ingredienser.',
        unreadAmounts > 0 && `Klarte ikke å lese mengden for ${unreadAmounts} ${unreadAmounts === 1 ? 'ingrediens' : 'ingredienser'}.`,
        unsureCount > 0 && `Claude er usikker på ${unsureCount} ${unsureCount === 1 ? 'rad' : 'rader'}, merket under.`,
        draft.steps.length === 0 && 'Fant ingen fremgangsmåte.',
        photoFailed && !photo && 'Fikk ikke hentet bildet.',
      ].filter((problem) => problem !== false)
    : []

  // Opened directly (e.g. after a reload) there is no history entry to go back to.
  function leave() {
    if (location.key === 'default') navigate(recipe ? `/oppskrifter/${recipe.id}` : '/oppskrifter', { replace: true })
    else navigate(-1)
  }

  async function close() {
    if (dirty && !(await confirm(recipe ? 'Forkaste endringene?' : 'Forkaste oppskriften?', 'Forkast'))) return
    leave()
  }

  function insertIngredientAfter(index: number) {
    const added = newIngredient()
    focusKey.current = added.key
    setIngredients((prev) => [...prev.slice(0, index + 1), added, ...prev.slice(index + 1)])
  }

  function insertStepAfter(index: number) {
    const added = newStep()
    focusKey.current = added.key
    setSteps((prev) => [...prev.slice(0, index + 1), added, ...prev.slice(index + 1)])
  }

  function focusedHeading() {
    const added = newHeading()
    focusKey.current = added.key
    return added
  }

  const updateIngredient = (key: string, patch: Partial<IngredientDraft> | Partial<HeadingRow>) =>
    setIngredients((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)))
  const updateStep = (key: string, patch: Partial<StepDraft> | Partial<HeadingRow>) =>
    setSteps((prev) => prev.map((s) => (s.key === key ? { ...s, ...patch } : s)))

  async function pickPhoto(file: File | undefined) {
    if (!file) return
    setReadingPhoto(true)
    try {
      setPhoto({ kind: 'new', photo: await preparePhoto(file) })
    } catch {
      fail('Kunne ikke lese bildet. Prøv et annet.')
    } finally {
      setReadingPhoto(false)
    }
  }

  function fail(message: string) {
    setError(message)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return

    if (!title.trim()) return fail('Oppskriften trenger en tittel.')

    if (servings === null) return fail('Velg hvor mange personer mengdene gjelder for.')

    const prepMinutes = parseMinutes(prep)
    const cookMinutes = parseMinutes(cook)
    if (prepMinutes === undefined || cookMinutes === undefined) return fail('Tid skrives som hele minutter.')

    const filled = withSections<IngredientDraft>(ingredients).filter((i) => i.quantity.trim() || i.unit || i.name.trim() || i.note.trim())
    if (filled.some((i) => !i.name.trim())) return fail('En ingrediens mangler navn.')
    const parsed = filled.map((i) => ({ ...i, amount: parseAmount(i.quantity) }))
    const unreadable = parsed.find((i) => i.amount === undefined)
    if (unreadable) return fail(`Forstår ikke mengden «${unreadable.quantity.trim()}» for ${unreadable.name.trim()}.`)

    const input = {
      title: title.trim(),
      servings,
      prepMinutes,
      cookMinutes,
      tags,
      imagePath: photo?.kind === 'saved' ? photo.path : null,
      notes: notes.trim() || null,
      sourceUrl,
      ingredients: parsed.map((i) => ({
        id: i.id,
        quantity: i.amount?.quantity ?? null,
        quantityMax: i.amount?.quantityMax ?? null,
        unit: i.unit || null,
        name: i.name.trim(),
        note: i.note.trim() || null,
        section: i.section,
      })),
      steps: withSections<StepDraft>(steps)
        .filter((s) => s.text.trim())
        .map((s) => ({ id: s.id, text: s.text.trim(), section: s.section })),
    }

    setError(null)
    setBusy(true)
    try {
      if (photo?.kind === 'new') input.imagePath = await uploadPhoto(photo.photo)
      if (recipe) {
        await updateRecipe(recipe.id, input)
        // Only after the recipe points at the new photo (or none); a leftover file is harmless.
        if (recipe.imagePath && recipe.imagePath !== input.imagePath) removePhoto(recipe.imagePath).catch(() => {})
        leave()
      } else {
        const id = await createRecipe(input)
        navigate(`/oppskrifter/${id}`, { replace: true })
      }
    } catch {
      fail('Kunne ikke lagre oppskriften. Sjekk nettet og prøv igjen.')
      setBusy(false)
    }
  }

  async function remove() {
    if (!recipe || busy) return
    if (!(await confirm(`Slette «${recipe.title}»? Dette kan ikke angres.`, 'Slett'))) return
    setBusy(true)
    try {
      await deleteRecipe(recipe.id, recipe.imagePath)
      navigate('/oppskrifter', { replace: true })
    } catch {
      fail('Kunne ikke slette oppskriften. Sjekk nettet og prøv igjen.')
      setBusy(false)
    }
  }

  return (
    <>
      <form className="editor" onSubmit={save} onKeyDown={keepOpenOnEnter} noValidate>
        <div className="task-header">
          <button type="button" className="float-button surface" aria-label="Avbryt" onClick={close}>
            <X size={22} aria-hidden />
          </button>
          <h1 className="page-title">{recipe ? 'Endre oppskrift' : 'Ny oppskrift'}</h1>
          <button type="submit" className="button-primary save-button" disabled={busy || readingPhoto}>
            {busy ? 'Lagrer…' : 'Lagre'}
          </button>
        </div>
        {draft && (
          <p className="editor-hint">
            {draft.sourceUrl && `Hentet fra ${siteName(draft.sourceUrl)}. `}
            {draft.readByClaude && 'Teksten er lest av Claude, som kan ta feil. '}
            {translated && 'Ingrediensene er oversatt til norsk. '}
            Sjekk at mengdene stemmer. Cups, oz, lb og °F regnes om til norske mål.
            Ingredienser uten noe i Mengde blir ikke skalert.
          </p>
        )}
        {problems.length > 0 && (
          <ul className="editor-problems">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <div className="editor-columns">
          <div className="editor-about">
            <div className="editor-photo">
              <label className="editor-photo-frame" aria-busy={readingPhoto}>
                {photoSrc ? (
                  <img src={photoSrc} alt="" />
                ) : (
                  <span className="editor-photo-empty">
                    <Camera size={28} strokeWidth={1.5} aria-hidden />
                    {readingPhoto ? 'Leser bildet…' : 'Legg til bilde'}
                  </span>
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-label={photo ? 'Bytt bilde' : 'Legg til bilde'}
                  onChange={(e) => {
                    pickPhoto(e.target.files?.[0])
                    // Lets the same file be picked again after removing it.
                    e.target.value = ''
                  }}
                />
              </label>
              {photo && (
                <div className="editor-photo-actions">
                  <span className="editor-photo-hint">{readingPhoto ? 'Leser bildet…' : 'Trykk på bildet for å bytte'}</span>
                  <button type="button" className="text-button" onClick={() => setPhoto(null)}>
                    Fjern bilde
                  </button>
                </div>
              )}
            </div>

            <div className="field">
              <label htmlFor="title">Tittel</label>
              <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="off" />
            </div>

            <div className="field-inline">
              <span className="field-label">Mengdene gjelder for</span>
              <ServingsStepper value={servings} onChange={setServings} />
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="prep">Forberedelse (min)</label>
                <input id="prep" value={prep} onChange={(e) => setPrep(e.target.value)} inputMode="numeric" autoComplete="off" />
              </div>
              <div className="field">
                <label htmlFor="cook">Tilberedning (min)</label>
                <input id="cook" value={cook} onChange={(e) => setCook(e.target.value)} inputMode="numeric" autoComplete="off" />
              </div>
            </div>

            <TagPicker value={tags} onChange={setTags} imported={draft} />
          </div>

          <div className="editor-content">
            <h2 className="section-title">Ingredienser</h2>
            <ul className="editor-ingredients" ref={ingredientsRef}>
              {ingredients.map((ingredient, index) =>
                isHeading(ingredient) ? (
                  <PartRow
                    key={ingredient.key}
                    row={ingredient}
                    onRename={(heading) => updateIngredient(ingredient.key, { heading })}
                    onEnter={() => insertIngredientAfter(index)}
                    handle={ingredientHandle(ingredient.key)}
                    onRemove={() => setIngredients((prev) => prev.filter((i) => i.key !== ingredient.key))}
                  />
                ) : (
                  <li
                    key={ingredient.key}
                    data-flip-id={ingredient.key}
                    onKeyDown={(e) => isEnterInInput(e) && insertIngredientAfter(index)}
                  >
                    <DragHandle label={`ingrediens ${index + 1}`} {...ingredientHandle(ingredient.key)} />
                    <div className="editor-ingredient-fields">
                      <div className="editor-ingredient-main">
                        <input
                          className="editor-input editor-quantity"
                          aria-label={`Mengde, ingrediens ${index + 1}`}
                          placeholder="Mengde"
                          value={ingredient.quantity}
                          onChange={(e) => updateIngredient(ingredient.key, { quantity: e.target.value })}
                          inputMode="text"
                          autoComplete="off"
                        />
                        <select
                          className="editor-input editor-unit"
                          aria-label={`Enhet, ingrediens ${index + 1}`}
                          value={ingredient.unit}
                          data-empty={!ingredient.unit || undefined}
                          onChange={(e) => updateIngredient(ingredient.key, { unit: e.target.value })}
                        >
                          <option value="">Enhet</option>
                          {UNITS.map((unit) => (
                            <option key={unit} value={unit}>
                              {unit}
                            </option>
                          ))}
                        </select>
                        <input
                          className="editor-input"
                          aria-label={`Navn, ingrediens ${index + 1}`}
                          placeholder="Ingrediens"
                          value={ingredient.name}
                          onChange={(e) => updateIngredient(ingredient.key, { name: e.target.value })}
                          autoComplete="off"
                        />
                      </div>
                      <div className="editor-ingredient-extra">
                        <input
                          className="editor-input"
                          aria-label={`Notat, ingrediens ${index + 1}`}
                          placeholder="Notat, f.eks. finhakket"
                          value={ingredient.note}
                          onChange={(e) => updateIngredient(ingredient.key, { note: e.target.value })}
                          autoComplete="off"
                        />
                        <RemoveButton
                          label={`ingrediens ${index + 1}`}
                          onRemove={() => setIngredients((prev) => prev.filter((i) => i.key !== ingredient.key))}
                        />
                      </div>
                      {draft && hasUnreadAmount(ingredient) && (
                        <p className="editor-row-problem">Mengden ble ikke lest. Flytt den til Mengde for at den skal skaleres.</p>
                      )}
                      {ingredient.translatedFrom && <p className="editor-translated">Oversatt fra «{ingredient.translatedFrom}»</p>}
                      {ingredient.unsure && (
                        <UnsureNote text={ingredient.unsure} onChecked={() => updateIngredient(ingredient.key, { unsure: null })} />
                      )}
                    </div>
                  </li>
                ),
              )}
            </ul>
            <div className="editor-add">
              <button type="button" className="text-button add-row" onClick={() => setIngredients((prev) => [...prev, newIngredient()])}>
                <Plus size={18} aria-hidden />
                Legg til ingrediens
              </button>
              <button type="button" className="text-button add-row" onClick={() => setIngredients((prev) => [...prev, focusedHeading()])}>
                <Plus size={18} aria-hidden />
                Legg til ny del
              </button>
            </div>

            <h2 className="section-title">Fremgangsmåte</h2>
            <ol className="editor-steps" ref={stepsRef}>
              {steps.map((step, index) =>
                isHeading(step) ? (
                  <PartRow
                    key={step.key}
                    row={step}
                    onRename={(heading) => updateStep(step.key, { heading })}
                    onEnter={() => insertStepAfter(index)}
                    handle={stepHandle(step.key)}
                    onRemove={() => setSteps((prev) => prev.filter((s) => s.key !== step.key))}
                  />
                ) : (
                  <li key={step.key} data-flip-id={step.key}>
                    <DragHandle label={`steg ${index + 1}`} {...stepHandle(step.key)} />
                    <span className="step-number">{steps.slice(0, index).filter((row) => !isHeading(row)).length + 1}</span>
                    <textarea
                      className="editor-input"
                      aria-label={`Steg ${index + 1}`}
                      placeholder="Beskriv steget"
                      rows={1}
                      value={step.text}
                      ref={growToFit}
                      onChange={(e) => {
                        updateStep(step.key, { text: e.target.value })
                        growToFit(e.target)
                      }}
                    />
                    <RemoveButton
                      label={`steg ${index + 1}`}
                      onRemove={() => setSteps((prev) => prev.filter((s) => s.key !== step.key))}
                    />
                    {step.unsure && <UnsureNote text={step.unsure} onChecked={() => updateStep(step.key, { unsure: null })} />}
                  </li>
                ),
              )}
            </ol>
            <div className="editor-add">
              <button type="button" className="text-button add-row" onClick={() => setSteps((prev) => [...prev, newStep()])}>
                <Plus size={18} aria-hidden />
                Legg til steg
              </button>
              <button
                type="button"
                className="text-button add-row"
                onClick={() => setSteps((prev) => [...prev, focusedHeading()])}
              >
                <Plus size={18} aria-hidden />
                Legg til ny del
              </button>
            </div>

            <h2 className="section-title">Notater</h2>
            <textarea
              className="editor-input"
              aria-label="Notater"
              placeholder="Tips, bytter eller hva som funket sist"
              rows={1}
              value={notes}
              ref={growToFit}
              onChange={(e) => {
                setNotes(e.target.value)
                growToFit(e.target)
              }}
            />

            {recipe && (
              <button type="button" className="text-button delete-recipe" onClick={remove} disabled={busy}>
                <Trash2 size={18} aria-hidden />
                Slett oppskrift
              </button>
            )}
          </div>
        </div>
      </form>
      {confirmDialog}
    </>
  )
}

function UnsureNote({ text, onChecked }: { text: string; onChecked: () => void }) {
  return (
    <div className="editor-row-problem editor-unsure">
      <span>Usikker: {text}</span>
      <button type="button" className="text-button" onClick={onChecked}>
        Sjekket
      </button>
    </div>
  )
}

type DragHandlers = ReturnType<ReturnType<typeof useDragSort>>

type PartRowProps = {
  row: HeadingRow
  handle: DragHandlers
  onRename: (heading: string) => void
  onEnter: () => void
  onRemove: () => void
}

function PartRow({ row, handle, onRename, onEnter, onRemove }: PartRowProps) {
  return (
    <li className="editor-heading" data-heading data-flip-id={row.key} onKeyDown={(e) => isEnterInInput(e) && onEnter()}>
      <DragHandle label={`del ${row.heading}`.trim()} {...handle} />
      <input
        className="editor-input"
        aria-label="Navn på delen"
        placeholder="Navn på delen, f.eks. Saus"
        value={row.heading}
        onChange={(e) => onRename(e.target.value)}
        autoComplete="off"
      />
      <RemoveButton label={`del ${row.heading}`.trim()} onRemove={onRemove} />
    </li>
  )
}

function RemoveButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button type="button" className="remove-row" aria-label={`Fjern ${label}`} onClick={onRemove}>
      <Trash2 size={18} aria-hidden />
    </button>
  )
}

function DragHandle({ label, ...handlers }: { label: string } & DragHandlers) {
  return (
    <button type="button" className="drag-handle" aria-label={`Flytt ${label}`} {...handlers}>
      <GripVertical size={20} aria-hidden />
    </button>
  )
}
