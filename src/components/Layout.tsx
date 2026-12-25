import { Outlet, ScrollRestoration, useMatches } from 'react-router-dom'
import { useSession } from '../lib/useSession'
import { LoginForm } from './LoginForm'
import { TabBar } from './TabBar'

export function Layout() {
  const { signedIn, loading } = useSession()
  const handles = useMatches().map((match) => match.handle as { fullscreen?: boolean; wide?: boolean } | undefined)
  const fullscreen = handles.some((handle) => handle?.fullscreen)
  const wide = handles.some((handle) => handle?.wide)

  if (loading) return null

  if (!signedIn) {
    return (
      <main className="page login-page">
        <h1 className="page-title">Oppskrifter</h1>
        <p className="muted">Logg inn for å se handlelisten og oppskriftene.</p>
        <LoginForm />
      </main>
    )
  }

  return (
    <>
      <main className={wide ? 'page page-wide' : 'page'}>
        <Outlet />
      </main>
      {!fullscreen && <TabBar />}
      <ScrollRestoration />
    </>
  )
}
