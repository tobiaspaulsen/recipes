import { MAX_SERVINGS } from '../components/ServingsStepper'
import { parseIngredient } from './parseIngredient'
import { resized } from './photos'
import { supabase } from './supabase'
import { fahrenheitToCelsius } from './temperature'

type DraftIngredient = {
  quantity: string
  unit: string
  name: string
  note: string
  section: string | null
  translatedFrom: string | null
  unsure: string | null
}

type DraftBasics = {
  title: string
  servings: number | null
  prepMinutes: number | null
  cookMinutes: number | null
}

type DraftStep = { text: string; section: string | null; unsure: string | null }

type ResultBasics = DraftBasics & { steps: string[]; stepSections?: (string | null)[]; stepsUnsure?: (string | null)[] }

export type RecipeDraft = DraftBasics & {
  steps: DraftStep[]
  ingredients: DraftIngredient[]
  imageUrl: string | null
  sourceUrl: string | null
  readByClaude: boolean
  cleanUpFailed: boolean
}

// Mirrors api/import-url.ts, where Claude reads the page. If that fails, the site's own recipe data comes as it is.
type LinkResult = { imageUrl: string | null; sourceUrl: string } & (
  | (ResultBasics & { ingredients: string[]; readByClaude?: undefined; cleanUpFailed: true })
  | (ParseResult & { readByClaude: true })
)

// Mirrors the format in api/parse.ts.
type ParseResult = ResultBasics & {
  ingredients: {
    line: string
    note: string | null
    section: string | null
    norwegian: { line: string; note: string | null } | null
    unsure: string | null
  }[]
}

async function post(path: string, payload: object | FormData, signal?: AbortSignal) {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Du må være logget inn.')

  const isForm = payload instanceof FormData
  const headers: Record<string, string> = { Authorization: `Bearer ${data.session.access_token}` }
  // For a form, the browser sets the type itself, with the boundary.
  if (!isForm) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(path, {
      method: 'POST',
      headers,
      body: isForm ? payload : JSON.stringify(payload),
      signal,
    })
  } catch {
    throw new Error('Fikk ikke kontakt. Sjekk nettet og prøv igjen.')
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.error ?? 'Noe gikk galt. Prøv igjen.')
  }
  return response
}

export async function importFromUrl(url: string, signal: AbortSignal): Promise<RecipeDraft> {
  const result: LinkResult = await (await post('/api/import-url', { url }, signal)).json()
  if (result.readByClaude) return { ...toDraft(result), imageUrl: result.imageUrl, sourceUrl: result.sourceUrl }
  return {
    ...result,
    servings: usableServings(result.servings),
    readByClaude: false,
    ingredients: result.ingredients.map((line) => ({ ...parseIngredient(line), note: '', section: null, translatedFrom: null, unsure: null })),
    steps: draftSteps(result),
  }
}

export async function importFromText(text: string, signal: AbortSignal): Promise<RecipeDraft> {
  return toDraft(await (await post('/api/parse', { text }, signal)).json())
}

// Same limit as in api/parse.ts.
const MAX_PHOTOS = 3

export async function importFromPhotos(files: File[], signal: AbortSignal): Promise<RecipeDraft> {
  if (files.length > MAX_PHOTOS) throw new Error(`Velg høyst ${MAX_PHOTOS} bilder.`)
  // Large enough for small print, while all of them fit in Vercel's 4.5 MB request limit.
  const side = files.length === 1 ? 2200 : 1800
  const form = new FormData()
  try {
    // One at a time: decoding several full-size photos at once can run iOS out of memory.
    for (const file of files) form.append('photo', await resized(file, side), 'photo.jpg')
  } catch {
    throw new Error('Kunne ikke lese bildet. Prøv et annet.')
  }
  return toDraft(await (await post('/api/parse', form, signal)).json())
}

function toDraft(result: ParseResult): RecipeDraft {
  return {
    ...result,
    servings: usableServings(result.servings),
    ingredients: result.ingredients.map(({ line, note, section, norwegian, unsure }) => {
      const shown = norwegian ?? { line, note }
      return {
        ...parseIngredient(shown.line),
        note: shown.note ?? '',
        section,
        translatedFrom: norwegian && [line, note].filter(Boolean).join(', '),
        unsure: unsure?.trim() || null,
      }
    }),
    steps: draftSteps(result),
    imageUrl: null,
    sourceUrl: null,
    readByClaude: true,
    cleanUpFailed: false,
  }
}

// Left empty rather than cut to the limit, which would scale every amount wrong.
const usableServings = (servings: number | null) =>
  servings !== null && servings >= 1 && servings <= MAX_SERVINGS ? servings : null

const draftSteps = ({ steps, stepSections, stepsUnsure }: ResultBasics): DraftStep[] =>
  steps.map((text, index) => ({
    text: fahrenheitToCelsius(text),
    section: stepSections?.[index]?.trim() || null,
    unsure: stepsUnsure?.[index]?.trim() || null,
  }))

export async function importImage(url: string, signal: AbortSignal) {
  return (await post('/api/import-image', { url }, signal)).blob()
}

export async function suggestTags(draft: RecipeDraft, tags: string[], signal: AbortSignal): Promise<string[]> {
  const { title, prepMinutes, cookMinutes } = draft
  const minutes = prepMinutes === null && cookMinutes === null ? null : (prepMinutes ?? 0) + (cookMinutes ?? 0)
  const ingredients = draft.ingredients.map((ingredient) => ingredient.name)
  const response = await post('/api/suggest-tags', { title, minutes, ingredients, tags }, signal)
  return (await response.json()).tags
}

export const siteName = (url: string) => new URL(url).hostname.replace(/^www\./, '')
