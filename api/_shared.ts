import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import { createClient } from '@supabase/supabase-js'

export const fail = (status: number, error: string) => Response.json({ error }, { status })

// Returns the error response to send, or null when the caller is logged in.
export async function rejectUnlessLoggedIn(request: Request) {
  // The Supabase URL and publishable key are public; Vercel needs them as project env vars at runtime.
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !supabaseKey) return fail(500, 'Serveren mangler Supabase-oppsett.')

  const token = request.headers.get('authorization')?.replace(/^Bearer /, '')
  if (!token) return fail(401, 'Ikke logget inn.')
  const { data, error } = await createClient(supabaseUrl, supabaseKey).auth.getUser(token)
  return error || !data.user ? fail(401, 'Ikke logget inn.') : null
}

export async function requestedUrl(request: Request) {
  const body = (await request.json().catch(() => null)) as { url?: unknown } | null
  return typeof body?.url === 'string' ? parseUrl(body.url.trim()) : null
}

function parseUrl(text: string) {
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    return isWebUrl(url) ? url : null
  } catch {
    return null
  }
}

const isWebUrl = (url: URL) => url.protocol === 'http:' || url.protocol === 'https:'

const privateAddresses = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  privateAddresses.addSubnet(network, prefix, 'ipv4')
}
for (const [network, prefix] of [
  ['::', 127],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  privateAddresses.addSubnet(network, prefix, 'ipv6')
}

async function assertPublic(url: URL) {
  if (!isWebUrl(url)) throw new Error('Not a web address')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true })
  if (addresses.some((a) => privateAddresses.check(a.address, a.family === 6 ? 'ipv6' : 'ipv4'))) {
    throw new Error('Private address')
  }
}

export async function fetchPublic(start: URL, accept: string) {
  const signal = AbortSignal.timeout(10_000)
  let url = start
  for (let redirects = 0; redirects <= 5; redirects++) {
    await assertPublic(url)
    const response = await fetch(url, {
      headers: {
        // Several recipe sites turn away requests that don't look like a browser.
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        Accept: accept,
        'Accept-Language': 'nb-NO,nb;q=0.9,en;q=0.8',
      },
      // Followed by hand so every hop is checked.
      redirect: 'manual',
      signal,
    })
    const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null
    if (!location) return response
    await response.body?.cancel()
    url = new URL(location, url)
  }
  throw new Error('Too many redirects')
}

export async function readUpTo(response: Response, maxBytes: number) {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of (response.body ?? []) as AsyncIterable<Uint8Array>) {
    size += chunk.length
    if (size > maxBytes) throw new Error('Response too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
