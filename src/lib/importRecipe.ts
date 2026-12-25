import { supabase } from './supabase'

// Mirrors RecipeDraft in api/import-url.ts.
export type RecipeDraft = {
  title: string
  servings: number | null
  prepMinutes: number | null
  cookMinutes: number | null
  ingredients: string[]
  steps: string[]
  imageUrl: string | null
  sourceUrl: string
}

async function post(path: string, url: string, signal?: AbortSignal) {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Du må være logget inn.')

  let response: Response
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify({ url }),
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
  return (await post('/api/import-url', url)).json()
}

export async function importImage(url: string, signal: AbortSignal) {
  return (await post('/api/import-image', url, signal)).blob()
}

export const siteName = (url: string) => new URL(url).hostname.replace(/^www\./, '')
