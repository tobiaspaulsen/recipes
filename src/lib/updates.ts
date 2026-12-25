import type { createBrowserRouter } from 'react-router-dom'

// These pages hold unsaved work or progress that a reload would lose.
const BUSY_PAGE = /^\/oppskrifter\/(ny(\/|$)|[^/]+\/(rediger|lag)$)/

const isTyping = () => document.activeElement?.matches('input, textarea, select') ?? false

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

  const reloadIfIdle = () => {
    const { location, navigation } = router.state
    if (outdated && navigation.state === 'idle' && !BUSY_PAGE.test(location.pathname) && !isTyping()) window.location.reload()
  }

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return
    // Offline, or the network isn't awake yet: the next return tries again.
    outdated ||= await newVersionExists().catch(() => false)
    reloadIfIdle()
  })
  router.subscribe(reloadIfIdle)
}
