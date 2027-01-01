import { useEffect, useState } from 'react'

// iOS keeps fixed elements anchored to the layout viewport, so the keyboard covers them;
// visualViewport tells how much of the bottom the keyboard is hiding. Null when there is no keyboard.
// Negative when iOS pans past the end of a short page to center the focused field.
export function useKeyboardInset() {
  const [inset, setInset] = useState<number | null>(null)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      // Judged by height alone: iOS can pan the viewport down until the whole bottom shows above the keyboard.
      const keyboardOpen = window.innerHeight - viewport.height > 150
      // Overscroll makes offsetTop negative.
      const hidden = window.innerHeight - viewport.height - Math.max(0, viewport.offsetTop)
      setInset(keyboardOpen ? hidden : null)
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
