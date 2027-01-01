import { Check, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { PlannedDinners } from '../components/PlannedDinners'
import { countDinners } from '../lib/counts'
import { fadeOut, useFlip } from '../lib/motion'
import { useDinnerPlan } from '../lib/useDinnerPlan'
import { useKeyboardInset } from '../lib/useKeyboardInset'
import { PULL_THRESHOLD, usePullToRefresh } from '../lib/usePullToRefresh'
import { useRecipes } from '../lib/useRecipes'
import { useShoppingList, type ShoppingItem } from '../lib/useShoppingList'

const LIST_END_GAP = 16

type Undo = { label: string; run: () => void }

export function ShoppingListPage() {
  const { items, loading, offline, pendingCount, error, refresh, add, toggle, rename, remove, clearChecked, restore } = useShoppingList()
  const [draft, setDraft] = useState('')
  const [addFocused, setAddFocused] = useState(false)
  const [barSettled, setBarSettled] = useState(false)
  const [undo, setUndo] = useState<Undo | null>(null)
  const keyboardInset = useKeyboardInset()
  const { pull, refreshing } = usePullToRefresh(refresh)
  const { recipes } = useRecipes()
  const { plan } = useDinnerPlan()
  const addInputRef = useRef<HTMLInputElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const openListRef = useRef<HTMLUListElement>(null)
  const openCountRef = useRef(0)
  const wasAdding = useRef(false)
  const doneRef = useRef<HTMLElement>(null)
  const clearing = useRef(false)
  // Stays false through the first loaded render, so the initial list doesn't animate in.
  const settled = useRef(false)

  useEffect(() => {
    if (!loading) settled.current = true
  }, [loading])

  useFlip(listRef, settled.current)

  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), 6000)
    return () => clearTimeout(timer)
  }, [undo])

  // Closes the keyboard, also because iOS lets the cursor drift out of a fixed field. Not on scroll events: iOS scrolls by itself on focus.
  useEffect(() => {
    let startX = 0
    let startY = 0
    const onStart = (event: TouchEvent) => {
      startX = event.touches[0].clientX
      startY = event.touches[0].clientY
    }
    const onMove = (event: TouchEvent) => {
      const dx = Math.abs(event.touches[0].clientX - startX)
      const dy = Math.abs(event.touches[0].clientY - startY)
      const field = document.activeElement
      if (dy > 10 && dy > dx && field instanceof HTMLInputElement) field.blur()
    }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
    }
  }, [])

  // After a screen lock or app switch iOS can focus the field again without showing the keyboard.
  useEffect(() => {
    let timer: number | undefined
    const onVisibilityChange = () => {
      window.clearTimeout(timer)
      addInputRef.current?.blur()
      // iOS may restore focus just after the page becomes visible.
      if (!document.hidden) timer = window.setTimeout(() => addInputRef.current?.blur(), 100)
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  function removeWithUndo(id: string) {
    const removed = remove(id)
    if (removed.length) setUndo({ label: `Slettet «${removed[0].name}»`, run: () => restore(removed) })
  }

  async function clearCheckedWithUndo() {
    if (clearing.current) return
    clearing.current = true
    await fadeOut(doneRef.current)
    clearing.current = false
    const removed = clearChecked()
    if (removed.length) {
      setUndo({ label: removed.length === 1 ? 'Fjernet 1 vare' : `Fjernet ${removed.length} varer`, run: () => restore(removed) })
    }
  }

  function undoRemoval() {
    undo?.run()
    setUndo(null)
  }

  const open = items.filter((item) => !item.checked)
  const done = items
    .filter((item) => item.checked)
    .sort((a, b) => (b.checkedAt ?? 0) - (a.checkedAt ?? 0))

  const adding = addFocused && keyboardInset !== null
  const openCount = open.length

  // The bar's position lags while iOS moves the viewport, so it stays hidden until the position stops changing.
  useEffect(() => {
    if (!adding) return setBarSettled(false)
    if (barSettled) return
    const timer = setTimeout(() => setBarSettled(true), 120)
    return () => clearTimeout(timer)
  }, [adding, keyboardInset, barSettled])

  // New items land at the end of the open list, so that end is kept just above the bar.
  useEffect(() => {
    const grew = openCount > openCountRef.current
    openCountRef.current = openCount
    const opened = adding && !wasAdding.current
    wasAdding.current = adding
    const viewport = window.visualViewport
    if (!adding || !viewport) return

    const keepListInView = (followEnd: boolean) => {
      const dock = dockRef.current
      const list = openListRef.current
      // On wide screens the bar sits above the list.
      if (!dock || !list || getComputedStyle(dock).position !== 'fixed') return
      const listEnd = list.getBoundingClientRect().bottom + window.scrollY
      const barTop = viewport.pageTop + viewport.height - dock.offsetHeight
      const emptySpace = Math.round(barTop - LIST_END_GAP - listEnd)
      if (emptySpace > 0) window.scrollBy(0, -emptySpace)
      else if (followEnd && emptySpace < 0) {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        window.scrollBy({ top: -emptySpace, behavior: reducedMotion ? 'auto' : 'smooth' })
      }
    }
    const onScroll = () => keepListInView(false)
    // The keyboard can still be growing when the first resize arrives.
    const onResize = () => keepListInView(true)

    keepListInView(opened || grew)
    viewport.addEventListener('resize', onResize)
    viewport.addEventListener('scroll', onScroll)
    window.addEventListener('scroll', onScroll)
    return () => {
      viewport.removeEventListener('resize', onResize)
      viewport.removeEventListener('scroll', onScroll)
      window.removeEventListener('scroll', onScroll)
    }
  }, [adding, openCount])

  function addDraft() {
    const name = draft.trim()
    if (!name) return
    add([{ name }])
    setDraft('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    addDraft()
  }

  // Handled here rather than as a form submit, which makes iOS dismiss the keyboard.
  function onAddKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    addDraft()
  }

  const recipeTitles = new Map(recipes?.map((recipe) => [recipe.id, recipe.title]))
  const rowProps = { recipeTitles, onToggle: toggle, onRename: rename, onRemove: removeWithUndo, animate: settled.current }

  return (
    <>
      {(pull > 0 || refreshing) && (
        <div
          className="pull-indicator surface"
          aria-hidden="true"
          style={{ opacity: refreshing ? 1 : Math.min(1, pull / PULL_THRESHOLD) }}
        >
          <RefreshCw
            size={18}
            className={refreshing ? 'spin' : undefined}
            style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }}
          />
        </div>
      )}

      <div className="page-header">
        <h1 className="page-title">Handleliste</h1>
        {open.length > 0 && <span className="muted">{open.length} igjen</span>}
      </div>

      {error && <p className="error">{error}</p>}
      {offline && (
        <p className="offline-note">
          {pendingCount > 0 ? 'Ikke på nett. Endringene sendes når du er tilbake.' : 'Ikke på nett. Viser sist lagrede liste.'}
        </p>
      )}

      <div
        ref={dockRef}
        className="dock dock-add"
        style={
          adding
            ? { bottom: keyboardInset, opacity: barSettled ? 1 : 0, transition: barSettled ? 'opacity 150ms ease-out' : 'none' }
            : undefined
        }
      >
        <form className="add-bar surface" onSubmit={submit}>
          <label htmlFor="new-item" className="sr-only">
            Ny vare
          </label>
          <input
            ref={addInputRef}
            id="new-item"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            // The normal focus on tap makes iOS scroll the list away to center the field.
            onMouseDown={(event) => {
              if (document.activeElement === event.currentTarget) return
              event.preventDefault()
              event.currentTarget.focus({ preventScroll: true })
            }}
            onFocus={() => setAddFocused(true)}
            onBlur={() => setAddFocused(false)}
            onKeyDown={onAddKeyDown}
            placeholder="Legg til vare"
            autoComplete="off"
            enterKeyHint="enter"
          />
          <button
            type="submit"
            aria-label="Legg til"
            disabled={!draft.trim()}
            // Keeps the keyboard open. Must be mousedown: on iOS, preventing pointerdown does not stop the blur.
            onMouseDown={(event) => event.preventDefault()}
          >
            <Plus size={20} strokeWidth={2.25} aria-hidden />
          </button>
        </form>
      </div>

      {plan && plan.length > 0 && <PlannedDinners plan={plan} />}

      {!loading && items.length === 0 && (
        <div className="empty">
          <h2>Ingenting på listen</h2>
          <p>Skriv inn det du trenger under «Legg til vare».</p>
        </div>
      )}

      <div ref={listRef}>
        <ul ref={openListRef} className="items">
          {open.map((item) => (
            <ItemRow key={item.id} item={item} {...rowProps} />
          ))}
        </ul>

        {done.length > 0 && (
          <section ref={doneRef}>
            <div className="done-header" data-flip-id="done-header">
              <h2>Handlet ({done.length})</h2>
              <button type="button" className="text-button" onClick={clearCheckedWithUndo}>
                Fjern handlet
              </button>
            </div>
            <ul className="items">
              {done.map((item) => (
                <ItemRow key={item.id} item={item} {...rowProps} />
              ))}
            </ul>
          </section>
        )}
      </div>

      {undo && (
        <div className="toast surface" role="status">
          <span>{undo.label}</span>
          <button type="button" className="text-button" onClick={undoRemoval}>
            Angre
          </button>
        </div>
      )}
    </>
  )
}

type ItemRowProps = {
  item: ShoppingItem
  recipeTitles: Map<string, string>
  onToggle: (id: string) => void
  onRename: (id: string, name: string) => void
  onRemove: (id: string) => void
  animate: boolean
}

function ItemRow({ item, recipeTitles, onToggle, onRename, onRemove, animate }: ItemRowProps) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(item.name)
  // Toggling moves the row to the other list, so it mounts fresh; only rows mounted after load pop their check.
  const [pop] = useState(animate)
  const rowRef = useRef<HTMLLIElement>(null)
  const source = item.recipeIds.length > 1 ? countDinners(item.recipeIds.length) : recipeTitles.get(item.recipeIds[0])

  async function removeAnimated() {
    await fadeOut(rowRef.current)
    onRemove(item.id)
  }

  function startEditing() {
    setValue(item.name)
    setEditing(true)
  }

  function save() {
    const name = value.trim()
    if (!name) removeAnimated()
    else if (name !== item.name) onRename(item.id, name)
    setEditing(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') save()
    if (event.key === 'Escape') setEditing(false)
  }

  return (
    <li ref={rowRef} className="item" data-checked={item.checked} data-pop={pop || undefined} data-flip-id={item.id}>
      <button
        type="button"
        className="check-button"
        role="checkbox"
        aria-checked={item.checked}
        aria-label={item.name}
        onClick={() => onToggle(item.id)}
      >
        <span className="check" aria-hidden="true">
          {item.checked && <Check size={14} strokeWidth={3} />}
        </span>
      </button>

      {editing ? (
        <>
          <input
            className="item-edit"
            aria-label={`Endre ${item.name}`}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onBlur={save}
            onKeyDown={onKeyDown}
            autoFocus
            autoComplete="off"
            enterKeyHint="done"
          />
          <button
            type="button"
            className="delete-button"
            aria-label={`Slett ${item.name}`}
            // Stops the blur from saving before the click lands. Must be mousedown: on iOS, preventing pointerdown is not enough.
            onMouseDown={(event) => event.preventDefault()}
            onClick={removeAnimated}
          >
            <Trash2 size={20} aria-hidden />
          </button>
        </>
      ) : (
        <button type="button" className="item-name" onClick={startEditing}>
          {item.name}
          {source && <span className="item-recipe">{source}</span>}
        </button>
      )}
    </li>
  )
}
