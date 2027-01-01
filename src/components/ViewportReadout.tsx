import { useEffect, useState } from 'react'

// Temporary: shows what iOS reports with the keyboard open. Remove once the add bar gap is fixed.
export function ViewportReadout() {
  const [text, setText] = useState('')

  useEffect(() => {
    const read = () => {
      const viewport = window.visualViewport
      const dock = document.querySelector('.dock-add')
      const rect = dock?.getBoundingClientRect()
      const root = document.documentElement
      const values = {
        inner: window.innerHeight,
        client: root.clientHeight,
        vvH: viewport?.height,
        vvTop: viewport?.offsetTop,
        vvPage: viewport?.pageTop,
        scrollY: window.scrollY,
        docH: root.scrollHeight,
        dockTop: rect?.top,
        dockBot: rect?.bottom,
        cssBot: dock ? parseFloat(getComputedStyle(dock).bottom) : undefined,
        app: matchMedia('(display-mode: standalone)').matches ? 1 : 0,
      }
      setText(
        Object.entries(values)
          .map(([name, value]) => `${name} ${value === undefined ? '-' : Math.round(value)}`)
          .join('  '),
      )
    }
    read()
    const timer = window.setInterval(read, 250)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: '100%',
        padding: '8px 24px',
        background: 'var(--field)',
        fontSize: 14,
        pointerEvents: 'none',
      }}
    >
      {text}
    </div>
  )
}
