import { useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

// Paper over the part of the page behind the iOS keyboard, which is see-through around its edges.
// Part of the page rather than fixed: iOS cuts fixed elements off at the bottom of the viewport.
export function KeyboardFill() {
  const [area, setArea] = useState({ top: 0, height: 0 })

  useLayoutEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      // Starts a little behind the add bar, so no gap shows between them.
      const top = viewport.pageTop + viewport.height - 20
      // Ends with the page, so it doesn't make the page longer.
      setArea({ top, height: Math.max(0, document.documentElement.scrollHeight - top) })
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    window.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      window.removeEventListener('scroll', update)
    }
  }, [])

  return createPortal(<div className="keyboard-fill" style={area} />, document.body)
}
