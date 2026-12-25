import { fail, fetchPublic, readUpTo, rejectUnlessLoggedIn, requestedUrl } from './_shared.js'
import { markNewNumbers, pastedText, readRecipe } from './parse.js'

export type RecipeDraft = {
  title: string
  servings: number | null
  prepMinutes: number | null
  cookMinutes: number | null
  ingredients: string[]
  steps: string[]
  // The part each step belongs to, in the same order as steps.
  stepSections: (string | null)[]
  imageUrl: string | null
  sourceUrl: string
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
type JsonObject = { [key: string]: Json }

// Sites that turn away anything but a real browser answer with one of these.
const BLOCKED = new Set([401, 403, 429])
const MAX_BYTES = 5_000_000
const MIN_PAGE_CHARACTERS = 200
const MAX_PAGE_CHARACTERS = 100_000

export async function POST(request: Request) {
  const rejected = await rejectUnlessLoggedIn(request)
  if (rejected) return rejected

  const pageUrl = await requestedUrl(request)
  if (!pageUrl) return fail(400, 'Det ser ikke ut som en lenke.')

  let html: string
  try {
    const page = await fetchPublic(pageUrl, 'text/html,application/xhtml+xml')
    if (BLOCKED.has(page.status)) return fail(502, 'Siden slipper oss ikke inn. Kopier oppskriften og lim inn teksten i stedet.')
    if (!page.ok) return fail(502, `Siden svarte med feil (${page.status}).`)
    html = decodePage(await readUpTo(page, MAX_BYTES), page.headers.get('content-type'))
  } catch {
    return fail(502, 'Fikk ikke hentet siden.')
  }

  const recipe = extractRecipe(html, pageUrl.href)
  if (recipe?.ingredients.length) return Response.json(await cleanUp(recipe, html))

  const response = await readPage(html, pageUrl.href)
  return !response.ok && recipe ? Response.json({ ...recipe, cleanUpFailed: true }) : response
}

// Recipe data has the ingredients as plain lines, so Claude splits out the notes and finds the parts on the page.
async function cleanUp(recipe: RecipeDraft, html: string) {
  try {
    const page = pageText(html).slice(0, MAX_PAGE_CHARACTERS)
    const read = await readRecipe([
      { type: 'text', text: `<recipe_data>\n${recipeText(recipe)}\n</recipe_data>\n<page_text>\n${page}\n</page_text>` },
    ])
    const cleaned = markNewNumbers(read, `${recipe.steps.join('\n')}\n${recipe.steps.length ? '' : page}`)
    const kept = cleaned.ingredients.map(({ line, note }) => `${line} ${note ?? ''}`)
    if (!keepsAmounts(recipe.ingredients, kept, recipe.steps)) throw new Error('The amounts were changed')
    if (recipe.steps.length && !cleaned.steps.length) throw new Error('The steps were left out')
    if (!keepsTimes(recipe.steps, cleaned.steps)) throw new Error('A time or temperature was left out')
    return {
      ...cleaned,
      title: recipe.title,
      servings: recipe.servings ?? cleaned.servings,
      prepMinutes: recipe.prepMinutes ?? (recipe.cookMinutes === null ? cleaned.prepMinutes : null),
      cookMinutes: recipe.cookMinutes ?? (recipe.prepMinutes === null ? cleaned.cookMinutes : null),
      imageUrl: recipe.imageUrl ?? sharedImage(html, recipe.sourceUrl),
      sourceUrl: recipe.sourceUrl,
      readByClaude: true,
    }
  } catch (error) {
    console.error('Cleaning up the recipe failed:', error instanceof Error ? error.message : error)
    return { ...recipe, cleanUpFailed: true }
  }
}

function recipeText(recipe: RecipeDraft) {
  const steps = recipe.steps.flatMap((step, index) => {
    const section = recipe.stepSections[index]
    return section && section !== recipe.stepSections[index - 1] ? [`${section}:`, step] : [step]
  })
  return [recipe.title, '', 'Ingredients:', ...recipe.ingredients, '', 'Steps:', ...steps].join('\n')
}

const DECIMALS: Record<string, string> = { '5': '1/2', '25': '1/4', '75': '3/4' }
const FRACTIONS: Record<string, string> = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8' }

// Catches amounts that were changed, dropped or made up. One line can become two, as in "1/2 tsp each thyme and oregano".
// Ingredients that only the method mentions bring their amounts from there.
export function keepsAmounts(before: string[], after: string[], method: string[]) {
  const numbers = (lines: string[]) => {
    const text = lines.join('\n').replace(/\bnotes?\s*\d+/gi, '')
    // Claude may write 0.5 as 1/2.
    const plain = text
      .replace(/[½¼¾⅓⅔⅛]/g, (fraction) => ` ${FRACTIONS[fraction]} `)
      .replace(/(\d+)[.,](5|25|75)(?!\d)/g, (_, whole, part) => (whole === '0' ? DECIMALS[part] : `${whole} ${DECIMALS[part]}`))
    return new Set(plain.match(/\d+/g))
  }
  const [listed, kept] = [numbers(before), numbers(after)]
  const known = new Set([...listed, ...numbers(method)])
  const withAmount = before.filter((line) => /[\d½¼¾⅓⅔⅛]/.test(line))
  return (
    [...listed].every((number) => kept.has(number)) &&
    [...kept].every((number) => known.has(number)) &&
    after.length >= withAmount.length
  )
}

const TIME_OR_HEAT = /(\d+)(?:\s*(?:[-–—]|to|til)\s*(\d+))?[\s-]*(?:[°º˚]|(?:grader|degrees|minutt|minute|min|sekund|second|sek|sec|time|hour|hr)(?!\p{L}{4}))/giu

export function keepsTimes(before: string[], after: string[]) {
  const kept = new Set(after.join('\n').match(/\d+/g))
  return [...before.join('\n').matchAll(TIME_OR_HEAT)].every(([, from, to]) => kept.has(from) && (!to || kept.has(to)))
}

async function readPage(html: string, sourceUrl: string) {
  const notFound = 'Fant ingen oppskrift på siden.'
  const page = pageText(html).slice(0, MAX_PAGE_CHARACTERS)
  // Pages built with JavaScript arrive almost empty.
  if (page.length < MIN_PAGE_CHARACTERS) return fail(422, notFound)
  try {
    const recipe = markNewNumbers(await readRecipe(pastedText(page)), page)
    if (!recipe.title.trim() || (!recipe.ingredients.length && !recipe.steps.length)) return fail(422, notFound)
    return Response.json({ ...recipe, readByClaude: true, imageUrl: sharedImage(html, sourceUrl), sourceUrl })
  } catch (error) {
    console.error('Reading the page failed:', error instanceof Error ? error.message : error)
    return fail(502, 'Klarte ikke å lese siden. Prøv igjen, eller lim inn teksten.')
  }
}

// Older Norwegian sites often use ISO-8859-1, where æ, ø and å break if read as UTF-8.
export function decodePage(bytes: Uint8Array, contentType: string | null) {
  const start = new TextDecoder('latin1').decode(bytes.subarray(0, 2048))
  const charset =
    /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(start)?.[1]
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

export function pageText(html: string) {
  const title = text(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1])
  const lines = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(head|script|style|noscript|template|svg|nav|footer|select|button|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    // Line breaks in the source mean nothing; the tags decide where lines end.
    .replace(/\s+/g, ' ')
    .replace(/<\/?(?:br|hr|p|div|li|ul|ol|dl|dt|dd|tr|table|h[1-6]|section|article|header|aside|main|blockquote)\b[^>]*>/gi, '\n')
    .split('\n')
  return [title, ...lines.map(text)].filter(Boolean).join('\n')
}

// The picture the page has chosen for sharing on social media.
export function sharedImage(html: string, pageUrl: string) {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/(?:property|name)\s*=\s*["']?(?:og:image|twitter:image)["'\s/>]/i.test(tag)) continue
    const content = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)
    const address = imageUrl(content?.[1] ?? content?.[2], pageUrl)
    if (address) return address
  }
  return null
}

export function extractRecipe(html: string, sourceUrl: string): RecipeDraft | null {
  const scripts = html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)
  for (const [, body] of scripts) {
    let parsed: Json
    try {
      // Some sites leave raw line breaks inside strings, which JSON forbids.
      parsed = JSON.parse(body.replace(/[\u0000-\u001f]+/g, ' ').trim())
    } catch {
      continue
    }
    const found = findRecipe(parsed)
    const draft = found && toDraft(found, sourceUrl)
    if (draft) return draft
  }
  return null
}

function findRecipe(node: Json): JsonObject | null {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipe(item)
      if (found) return found
    }
    return null
  }
  if (!node || typeof node !== 'object') return null
  const type = node['@type']
  if (type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'))) return text(node.name) ? node : null
  return findRecipe(node['@graph'] ?? null) ?? findRecipe(node.mainEntity ?? null)
}

function toDraft(recipe: JsonObject, sourceUrl: string): RecipeDraft | null {
  const title = text(recipe.name)
  if (!title) return null
  const prepMinutes = minutes(recipe.prepTime)
  const cookMinutes = minutes(recipe.cookTime)
  const method = steps(recipe.recipeInstructions)
  return {
    title,
    servings: servings(recipe.recipeYield),
    prepMinutes,
    // Some sites only give a total time.
    cookMinutes: prepMinutes === null && cookMinutes === null ? minutes(recipe.totalTime) : cookMinutes,
    ingredients: list(recipe.recipeIngredient).map(text).filter(Boolean),
    steps: method.map((step) => step.text),
    stepSections: sectionsOf(method),
    imageUrl: imageUrl(recipe.image, sourceUrl),
    sourceUrl,
  }
}

const list = (value: Json | undefined): Json[] => (Array.isArray(value) ? value : value == null ? [] : [value])

function text(value: Json | undefined): string {
  if (typeof value === 'number') return String(value)
  if (typeof value !== 'string') return ''
  return decodeEntities(value.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

const ENTITIES: Record<string, string> = {
  ...{ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', deg: '°' },
  ...{ aelig: 'æ', oslash: 'ø', aring: 'å', AElig: 'Æ', Oslash: 'Ø', Aring: 'Å', eacute: 'é', egrave: 'è' },
  ...{ frac12: '½', frac14: '¼', frac34: '¾' },
}

function decodeEntities(value: string) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (entity, code: string) => {
    if (code[0] === '#') {
      const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
      return point <= 0x10ffff ? String.fromCodePoint(point) : entity
    }
    return ENTITIES[code] ?? ENTITIES[code.toLowerCase()] ?? entity
  })
}

type Step = { text: string; section: string | null }

const hasType = (item: JsonObject, type: string) => list(item['@type']).includes(type)

// recipeInstructions is a string, a list of strings, HowToSteps, or HowToSections holding HowToSteps.
function steps(value: Json | undefined, section: string | null = null): Step[] {
  return list(value).flatMap((item): Step[] => {
    if (typeof item === 'string') {
      const lines = item.split(/\n|<br\s*\/?>|<\/(?:li|p|div)>/i).map(text)
      return lines.filter(Boolean).map((line) => ({ text: line, section }))
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) return []
    if (item.itemListElement) {
      return steps(item.itemListElement, hasType(item, 'HowToSection') ? text(item.name) || null : section)
    }
    const line = text(item.text ?? item.name)
    return line ? [{ text: line, section }] : []
  })
}

// One name for the whole method, such as "Instructions", says nothing.
const sectionsOf = (all: Step[]) =>
  new Set(all.map((step) => step.section)).size > 1 ? all.map((step) => step.section) : all.map(() => null)

// image is a URL, an ImageObject, or a list of either.
function imageUrl(value: Json | undefined, pageUrl: string) {
  for (const item of list(value)) {
    const address = text(item && typeof item === 'object' && !Array.isArray(item) ? (item.url ?? item.contentUrl) : item)
    if (address && URL.canParse(address, pageUrl)) return new URL(address, pageUrl).href
  }
  return null
}

function servings(value: Json | undefined) {
  for (const item of list(value)) {
    const match = text(item).match(/\d+/)
    if (match) return Number(match[0])
  }
  return null
}

// ISO 8601 durations such as "PT1H30M" or "P0DT45M".
function minutes(value: Json | undefined) {
  const match = typeof value === 'string' ? value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/i) : null
  if (!match) return null
  const total = Number(match[1] ?? 0) * 1440 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)
  return total > 0 ? total : null
}
