import type { createBrowserRouter } from 'react-router-dom'

// These pages hold unsaved work or progress that a reload would lose.
const BUSY_PAGE = /^\/oppskrifter\/(ny\/|[^/]+\/(rediger|lag)$)/

const hasText = () =>
  [...document.querySelectorAll<HTMLInputElement>('input:not([type=checkbox], [type=radio]), textarea')].some((field) =>
    field.value.trim(),
  )

async function newVersionExists() {
  // no-store makes the service worker stay out of it (see sw.js).
  const response = await fetch('/', { cache: 'no-store' })
  if (!response.ok) return false
  const html = await response.text()
  const running = [...document.querySelectorAll('script[src^="/assets/"], link[rel="stylesheet"][href^="/assets/"]')].map(
    (element) => element.getAttribute('src') ?? element.getAttribute('href')!,
  )
  // Without assets it isn't our page, such as the login page of a hotel wifi.
  return html.includes('/assets/') && running.some((asset) => !html.includes(asset))
}

// An installed app can stay open for days, so it reloads itself when a new version is out.
export function watchForUpdates(router: ReturnType<typeof createBrowserRouter>) {
  let outdated = false
  let photoPickedAt: string | null = null

  const reloadIfIdle = () => {
    const { location, navigation } = router.state
    const busy = BUSY_PAGE.test(location.pathname) || location.key === photoPickedAt || hasText()
    if (outdated && navigation.state === 'idle' && !busy) window.location.reload()
  }

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return
    // Offline, or the network isn't awake yet: the next return tries again.
    outdated ||= await newVersionExists().catch(() => false)
    reloadIfIdle()
  })
  // Coming back from the camera also counts as returning to the app.
  document.addEventListener('click', (event) => {
    if ((event.target as Element).matches('input[type=file]')) photoPickedAt = router.state.location.key
  })
  // Waits until the page just left, and its fields, are off the screen.
  router.subscribe(() => setTimeout(reloadIfIdle, 500))
}
