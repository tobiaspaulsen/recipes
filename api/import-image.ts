import { fail, fetchPublic, readUpTo, rejectUnlessLoggedIn, requestedUrl } from './_shared.js'

// Vercel caps function responses at 4.5 MB.
const MAX_BYTES = 4_000_000

// The browser can't read most sites' images itself (no CORS headers), so they come through here.
export async function POST(request: Request) {
  const rejected = await rejectUnlessLoggedIn(request)
  if (rejected) return rejected

  const url = await requestedUrl(request)
  if (!url) return fail(400, 'Det ser ikke ut som en lenke.')

  try {
    const image = await fetchPublic(url, 'image/webp,image/jpeg,image/png')
    const type = image.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? ''
    if (!image.ok || !/^image\/(jpeg|png|webp|avif|gif)$/.test(type)) return fail(502, 'Fikk ikke hentet bildet.')
    return new Response(await readUpTo(image, MAX_BYTES), {
      headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' },
    })
  } catch {
    return fail(502, 'Fikk ikke hentet bildet.')
  }
}
