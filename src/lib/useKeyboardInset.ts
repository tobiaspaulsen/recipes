import { useEffect, useState } from 'react'

// iOS keeps fixed elements anchored to the layout viewport, so the keyboard covers them;
// visualViewport tells how much of the bottom the keyboard is hiding. Null when there is no keyboard.
export function useKeyboardInset() {
  const [inset, setInset] = useState<number | null>(null)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      // On a page too short to scroll, iOS shrinks innerHeight along with the keyboard, but not clientHeight.
      const layoutHeight = Math.max(window.innerHeight, document.documentElement.clientHeight)
      // Judged by height alone: iOS can pan the viewport down until the whole bottom shows above the keyboard.
      const keyboardOpen = layoutHeight - viewport.height > 150
      // Overscroll makes offsetTop negative.
      const hidden = layoutHeight - viewport.height - Math.max(0, viewport.offsetTop)
      setInset(keyboardOpen ? Math.max(0, hidden) : null)
    }
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])

  return inset
}
