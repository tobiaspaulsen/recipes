import { parseIngredient } from './parseIngredient'
import { supabase } from './supabase'
import { fahrenheitToCelsius } from './temperature'

type DraftIngredient = { quantity: string; unit: string; name: string; note: string; section: string | null }

type DraftBasics = {
  title: string
  servings: number | null
  prepMinutes: number | null
  cookMinutes: number | null
}

type DraftStep = { text: string; section: string | null }

type ResultBasics = DraftBasics & { steps: string[]; stepSections?: (string | null)[] }

export type RecipeDraft = DraftBasics & {
  steps: DraftStep[]
  ingredients: DraftIngredient[]
  imageUrl: string | null
  sourceUrl: string | null
  readByClaude: boolean
}

// Mirrors api/import-url.ts, where Claude reads the pages that have no recipe data.
type LinkResult = { imageUrl: string | null; sourceUrl: string } & (
  | (ResultBasics & { ingredients: string[]; readByClaude?: undefined })
  | (ParseResult & { readByClaude: true })
)

// Mirrors the format in api/parse.ts.
type ParseResult = ResultBasics & { ingredients: { line: string; note: string | null; section: string | null }[] }

async function post(path: string, payload: object, signal?: AbortSignal) {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Du må være logget inn.')

  let response: Response
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify(payload),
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

export async function importFromUrl(url: string): Promise<RecipeDraft> {
  const result: LinkResult = await (await post('/api/import-url', { url })).json()
  if (result.readByClaude) return { ...toDraft(result), imageUrl: result.imageUrl, sourceUrl: result.sourceUrl }
  return {
    ...result,
    readByClaude: false,
    ingredients: result.ingredients.map((line) => ({ ...parseIngredient(line), note: '', section: null })),
    steps: draftSteps(result),
  }
}

export async function importFromText(text: string): Promise<RecipeDraft> {
  return toDraft(await (await post('/api/parse', { text })).json())
}

function toDraft(result: ParseResult): RecipeDraft {
  return {
    ...result,
    servings: result.servings && Math.min(50, Math.max(1, result.servings)),
    ingredients: result.ingredients.map(({ line, note, section }) => ({
      ...parseIngredient(line),
      note: note ?? '',
      section,
    })),
    steps: draftSteps(result),
    imageUrl: null,
    sourceUrl: null,
    readByClaude: true,
  }
}

const draftSteps = ({ steps, stepSections }: ResultBasics): DraftStep[] =>
  steps.map((text, index) => ({ text: fahrenheitToCelsius(text), section: stepSections?.[index]?.trim() || null }))

export async function importImage(url: string, signal: AbortSignal) {
  return (await post('/api/import-image', { url }, signal)).blob()
}

export const siteName = (url: string) => new URL(url).hostname.replace(/^www\./, '')
