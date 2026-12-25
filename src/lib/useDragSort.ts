import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { slideFrom } from './motion'

const SCROLL_EDGE = 96
const MAX_SCROLL_STEP = 14

const marginTop = (row: HTMLElement) => parseFloat(getComputedStyle(row).marginTop)

// The blocks that trade places when the row with this key moves: whole parts for a heading with rows under it, otherwise single rows.
function blocksFor(list: HTMLElement, key: string) {
  const rows = [...list.querySelectorAll<HTMLElement>('[data-flip-id]')]
  const parts: HTMLElement[][] = []
  for (const row of rows) {
    if ('heading' in row.dataset) parts.push([row])
    // Rows above the first heading are left out: a part moved above them would swallow them.
    else parts.at(-1)?.push(row)
  }
  const isMoved = (block: HTMLElement[]) => block[0].dataset.flipId === key
  const part = parts.find(isMoved)
  const blocks = part && part.length > 1 ? parts : rows.map((row) => [row])
  return { blocks, from: blocks.findIndex(isMoved) }
}

function rowsBetween(blocks: HTMLElement[][], from: number, to: number) {
  const passed = to > from ? blocks.slice(from + 1, to + 1) : blocks.slice(to, from)
  return Math.sign(to - from) * passed.flat().length
}

// Drags the [data-flip-id] children of a list by a handle. The order only changes on drop:
// moving the row in the DOM mid-drag would release the pointer capture.
export function useDragSort(container: RefObject<HTMLElement | null>, onMove: (key: string, count: number, delta: number) => void) {
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  function onPointerDown(event: PointerEvent<HTMLElement>, key: string) {
    const list = container.current
    if (!list || stop.current || !event.isPrimary || event.button !== 0) return
    const { blocks, from } = blocksFor(list, key)
    if (from < 0) return

    const handle = event.currentTarget
    const dragged = blocks[from]
    const boxes = blocks.map((block) => {
      const top = block[0].getBoundingClientRect().top + window.scrollY
      const bottom = block[block.length - 1].getBoundingClientRect().bottom + window.scrollY
      return { top, bottom, middle: (top + bottom) / 2 }
    })
    const own = boxes[from]
    // A heading has no top margin when it is first, so the one that takes over the first place loses its own.
    const margin = from === 0 && blocks.length > 1 ? marginTop(dragged[0]) || marginTop(blocks[1][0]) : marginTop(dragged[0])
    const space = own.bottom - own.top + margin + (parseFloat(getComputedStyle(list).rowGap) || 0)
    const startY = event.clientY
    const startScroll = window.scrollY
    let pointerY = startY
    let to = from
    let frame = 0

    function scrollAtEdge() {
      const viewport = window.visualViewport
      const top = (viewport?.offsetTop ?? 0) + SCROLL_EDGE
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - SCROLL_EDGE
      // Compared with the start too, so grabbing a row near the edge doesn't scroll at once.
      const past = pointerY < Math.min(top, startY) ? pointerY - top : pointerY > Math.max(bottom, startY) ? pointerY - bottom : 0
      if (past) window.scrollBy(0, Math.max(-1, Math.min(1, past / SCROLL_EDGE)) * MAX_SCROLL_STEP)
    }

    function shift(block: HTMLElement[], transform: string) {
      for (const row of block) row.style.transform = transform
    }

    function update() {
      scrollAtEdge()
      const wanted = pointerY - startY + window.scrollY - startScroll
      const offset = Math.max(boxes[0].top - own.top, Math.min(boxes[boxes.length - 1].bottom - own.bottom, wanted))
      shift(dragged, `translateY(${offset}px)`)

      to = from
      blocks.forEach((block, index) => {
        if (index === from) return
        const { middle } = boxes[index]
        const passed = index > from ? own.bottom + offset > middle : own.top + offset < middle
        if (passed) to = index > from ? Math.max(to, index) : Math.min(to, index)
        shift(block, passed ? `translateY(${index > from ? -space : space}px)` : '')
      })
      frame = requestAnimationFrame(update)
    }

    function finish(commit: boolean) {
      cancelAnimationFrame(frame)
      handle.removeEventListener('pointermove', onPointerMove)
      handle.removeEventListener('pointerup', onPointerUp)
      handle.removeEventListener('lostpointercapture', onLost)
      stop.current = null

      const drawnTop = dragged[0].getBoundingClientRect().top
      // The transforms stay on until useFlip has read them, so the rows continue from where they are drawn.
      const changed = commit && to !== from
      if (changed) flushSync(() => onMove(key, dragged.length, rowsBetween(blocks, from, to)))
      list!.removeAttribute('data-sorting')
      dragged[0].style.removeProperty('--dragged-height')
      for (const row of dragged) row.removeAttribute('data-dragged')
      for (const block of blocks) shift(block, '')
      if (changed) return
      const offset = drawnTop - dragged[0].getBoundingClientRect().top
      for (const row of dragged) slideFrom(row, offset)
    }

    const onPointerMove = (e: globalThis.PointerEvent) => {
      pointerY = e.clientY
    }
    const onPointerUp = () => finish(true)
    const onLost = () => finish(false)

    handle.setPointerCapture(event.pointerId)
    handle.addEventListener('pointermove', onPointerMove)
    handle.addEventListener('pointerup', onPointerUp)
    handle.addEventListener('lostpointercapture', onLost)
    stop.current = () => finish(false)
    list.setAttribute('data-sorting', '')
    dragged[0].style.setProperty('--dragged-height', `${own.bottom - own.top}px`)
    dragged.forEach((row, index) => row.setAttribute('data-dragged', index === 0 ? 'first' : ''))
    frame = requestAnimationFrame(update)
  }

  function onKeyDown(event: KeyboardEvent, key: string) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const list = container.current
    if (!list || stop.current) return
    const { blocks, from } = blocksFor(list, key)
    const to = from + (event.key === 'ArrowUp' ? -1 : 1)
    if (from >= 0 && blocks[to]) onMove(key, blocks[from].length, rowsBetween(blocks, from, to))
  }

  return (key: string) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => onPointerDown(event, key),
    onKeyDown: (event: KeyboardEvent) => onKeyDown(event, key),
  })
}
