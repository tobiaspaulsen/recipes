import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import { totalMinutes, type RecipeSummary } from './useRecipes'

type PlannedRecipe = Pick<RecipeSummary, 'title' | 'minutes' | 'imagePath'>

export type PlannedDinner = {
  id: string
  recipeId: string
  servings: number
  createdAt: string
  // When its ingredients were put on the shopping list.
  shoppedAt: string | null
  recipe: PlannedRecipe
}

type Row = {
  id: string
  recipe_id: string
  servings: number
  created_at: string
  shopped_at: string | null
  recipes: {
    title: string
    prep_minutes: number | null
    cook_minutes: number | null
    image_path: string | null
  } | null
}

type Change = (plan: PlannedDinner[]) => PlannedDinner[]
type State = { server: PlannedDinner[] | null; pending: Change[]; loadFailed: boolean; saveError: string | null }

const CACHE_KEY = 'dinner-plan'
const DUPLICATE = '23505'

const toDinner = (row: Row, recipe: NonNullable<Row['recipes']>): PlannedDinner => ({
  id: row.id,
  recipeId: row.recipe_id,
  servings: row.servings,
  createdAt: row.created_at,
  shoppedAt: row.shopped_at,
  recipe: {
    title: recipe.title,
    minutes: totalMinutes(recipe),
    imagePath: recipe.image_path,
  },
})

const table = () => supabase.from('planned_dinners')

// Cached so the line on the shopping list is there on the first frame, instead of pushing the list down.
function load(): PlannedDinner[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    return raw ? (JSON.parse(raw) as PlannedDinner[]) : null
  } catch {
    return null
  }
}

// Shared by all pages, so a dinner added on one page is there when the next one opens, also before it is saved.
let state: State = { server: load(), pending: [], loadFailed: false, saveError: null }
const listeners = new Set<() => void>()
let latest = 0
let queue: Promise<void> = Promise.resolve()

function setState(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

function setServer(server: PlannedDinner[]) {
  setState({ server })
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(server))
  } catch {
    // Storage full or blocked: the plan just loads a moment later next time.
  }
}

async function refresh() {
  const request = ++latest
  const { data, error } = await table()
    .select('id, recipe_id, servings, created_at, shopped_at, recipes (title, prep_minutes, cook_minutes, image_path)')
    .order('created_at')
    .returns<Row[]>()
  // A change was made while this was in flight, so the result may be stale. Saving it refreshes again.
  if (request !== latest) return
  setState({ loadFailed: error !== null })
  if (!error) setServer(data.flatMap((row) => (row.recipes ? [toDinner(row, row.recipes)] : [])))
}

// Sent one at a time, or quick taps on the servings could arrive in the wrong order.
function change(apply: Change, send: () => PromiseLike<{ error: { code: string } | null }>, failed: string) {
  latest++
  setState({ pending: [...state.pending, apply], saveError: null })
  queue = queue.then(async () => {
    const { error } = await send()
    // A duplicate means the other phone planned the same recipe first.
    if (error && error.code !== DUPLICATE) setState({ saveError: failed })
    else if (state.server) setServer(apply(state.server))
    setState({ pending: state.pending.filter((other) => other !== apply) })
    if (state.pending.length === 0) await refresh()
  })
}

const without = (id: string): Change => (plan) => plan.filter((dinner) => dinner.id !== id)

const including = (dinner: PlannedDinner): Change => (plan) =>
  plan.some((other) => other.recipeId === dinner.recipeId)
    ? plan
    : [...plan, dinner].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))

const insert = (dinner: PlannedDinner, failed: string) =>
  change(
    including(dinner),
    () =>
      table().insert({
        id: dinner.id,
        recipe_id: dinner.recipeId,
        servings: dinner.servings,
        created_at: dinner.createdAt,
        shopped_at: dinner.shoppedAt,
      }),
    failed,
  )

const actions = {
  add: ({ id, title, minutes, imagePath }: PlannedRecipe & { id: string }, servings: number) =>
    insert(
      {
        id: crypto.randomUUID(),
        recipeId: id,
        servings,
        createdAt: new Date().toISOString(),
        shoppedAt: null,
        recipe: { title, minutes, imagePath },
      },
      `Kunne ikke legge «${title}» i planen.`,
    ),
  setServings: ({ id, recipe }: PlannedDinner, servings: number) =>
    change(
      (plan) => plan.map((dinner) => (dinner.id === id ? { ...dinner, servings } : dinner)),
      () => table().update({ servings }).eq('id', id),
      `Kunne ikke endre antall personer for «${recipe.title}».`,
    ),
  markShopped: (dinners: PlannedDinner[]) => {
    const ids = dinners.map((dinner) => dinner.id)
    const shoppedAt = new Date().toISOString()
    change(
      (plan) => plan.map((dinner) => (ids.includes(dinner.id) ? { ...dinner, shoppedAt } : dinner)),
      () => table().update({ shopped_at: shoppedAt }).in('id', ids),
      'Varene er lagt til, men planen ble ikke oppdatert. Legger du til igjen, får du dem dobbelt.',
    )
  },
  remove: ({ id, recipe }: PlannedDinner) =>
    change(without(id), () => table().delete().eq('id', id), `Kunne ikke fjerne «${recipe.title}» fra planen.`),
  undoRemove: (dinner: PlannedDinner) => insert(dinner, `Kunne ikke legge «${dinner.recipe.title}» tilbake i planen.`),
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useDinnerPlan() {
  const { server, pending, loadFailed, saveError } = useSyncExternalStore(subscribe, () => state)

  useEffect(() => {
    const update = () => {
      if (state.pending.length === 0) refresh()
    }
    update()
    // channel() returns an existing channel with the same name, and removal is async, so a page switch would get the dying one.
    const channel = supabase
      .channel(`planned_dinners:${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'planned_dinners' }, update)
      .subscribe()
    // iOS suspends the realtime socket in the background; catch up when the app comes back.
    const onVisible = () => document.visibilityState === 'visible' && update()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', update)
    return () => {
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', update)
      setState({ saveError: null })
    }
  }, [])

  const plan = server && pending.reduce((current, apply) => apply(current), server)
  const loadError = plan ? 'Kunne ikke oppdatere planen. Viser den som sist ble hentet.' : 'Kunne ikke hente planen.'
  return { plan, error: saveError ?? (loadFailed ? loadError : null), ...actions }
}
