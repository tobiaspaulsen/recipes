import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { slideFrom } from './motion'

const SCROLL_EDGE = 96
const MAX_SCROLL_STEP = 14

// Drags the [data-flip-id] children of a list by a handle. The order only changes on drop:
// moving the row in the DOM mid-drag would release the pointer capture.
export function useDragSort(container: RefObject<HTMLElement | null>, onMove: (key: string, delta: number) => void) {
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  function onPointerDown(event: PointerEvent<HTMLElement>, key: string) {
    const list = container.current
    if (!list || stop.current || !event.isPrimary || event.button !== 0) return
    const rows = [...list.querySelectorAll<HTMLElement>('[data-flip-id]')]
    const from = rows.findIndex((row) => row.dataset.flipId === key)
    if (from < 0) return

    const handle = event.currentTarget
    const dragged = rows[from]
    const boxes = rows.map((row) => {
      const { top, height } = row.getBoundingClientRect()
      return { top: top + window.scrollY, bottom: top + window.scrollY + height, middle: top + window.scrollY + height / 2 }
    })
    const own = boxes[from]
    const space =
      own.bottom - own.top + parseFloat(getComputedStyle(dragged).marginTop) + (parseFloat(getComputedStyle(list).rowGap) || 0)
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

    function update() {
      scrollAtEdge()
      const wanted = pointerY - startY + window.scrollY - startScroll
      const offset = Math.max(boxes[0].top - own.top, Math.min(boxes[boxes.length - 1].bottom - own.bottom, wanted))
      dragged.style.transform = `translateY(${offset}px)`

      to = from
      rows.forEach((row, index) => {
        if (index === from) return
        const { middle } = boxes[index]
        const passed = index > from ? own.bottom + offset > middle : own.top + offset < middle
        if (passed) to = index > from ? Math.max(to, index) : Math.min(to, index)
        row.style.transform = passed ? `translateY(${index > from ? -space : space}px)` : ''
      })
      frame = requestAnimationFrame(update)
    }

    function finish(commit: boolean) {
      cancelAnimationFrame(frame)
      handle.removeEventListener('pointermove', onPointerMove)
      handle.removeEventListener('pointerup', onPointerUp)
      handle.removeEventListener('lostpointercapture', onLost)
      stop.current = null

      const drawnTop = dragged.getBoundingClientRect().top
      // The transforms stay on until useFlip has read them, so the rows continue from where they are drawn.
      const changed = commit && to !== from
      if (changed) flushSync(() => onMove(key, to - from))
      list!.removeAttribute('data-sorting')
      dragged.removeAttribute('data-dragged')
      for (const row of rows) row.style.transform = ''
      if (!changed) slideFrom(dragged, drawnTop - dragged.getBoundingClientRect().top)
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
    dragged.setAttribute('data-dragged', '')
    frame = requestAnimationFrame(update)
  }

  function onKeyDown(event: KeyboardEvent, key: string) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    if (!stop.current) onMove(key, event.key === 'ArrowUp' ? -1 : 1)
  }

  return (key: string) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => onPointerDown(event, key),
    onKeyDown: (event: KeyboardEvent) => onKeyDown(event, key),
  })
}
