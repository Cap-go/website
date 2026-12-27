import { splitLocalePath } from './localizedLegacyPathRedirect'

interface OfferHtmlElement {
  setAttribute(name: string, value: string): void
  append(content: string, options?: { html?: boolean }): void
  remove(): void
}

interface OfferHtmlElementHandler {
  element(element: OfferHtmlElement): void
}

interface OfferHtmlRewriter {
  on(selector: string, handler: OfferHtmlElementHandler): OfferHtmlRewriter
  transform(response: Response): Response
}

type OfferHtmlRewriterConstructor = new () => OfferHtmlRewriter

const ATTRIBUTION_COOKIE_NAME = 'capgo_attribution'
const PAID_OFFERS = new Set(['trial_card', 'direct'])
const ATTRIBUTION_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000
const OFFER_CLOCK_SKEW_MS = 24 * 60 * 60 * 1000
// Guards cached pre-deploy HTML (or independent web rollbacks) whose older Attribution.astro
// script sets data-offer="direct" even after the edge stripped [data-direct-copy].
const TRIAL_OFFER_GUARD_SCRIPT = `<script>(function(){var r=document.documentElement;if(r.getAttribute('data-offer')!=='direct')return;r.removeAttribute('data-offer');var hasCookie=false;try{hasCookie=document.cookie.indexOf('capgo_attribution=')!==-1}catch(e){}var aff=['affonso','atp','aff','via','ref'];var u=null;var hasAff=false;if(typeof URL==='function'&&location.href){try{u=new URL(location.href);for(var i=0;i<aff.length;i++){if(u.searchParams.get(aff[i])){hasAff=true;break}}}catch(e){u=null}}var sec=location.protocol==='https:'?'; secure':'';var storageOk=false;var synced=false;try{synced=sessionStorage.getItem('capgo_offer_sync')==='1';if(hasCookie&&!synced)sessionStorage.setItem('capgo_offer_sync','1');storageOk=true}catch(e){}if(hasCookie&&storageOk){if(!synced){if(hasAff){try{document.cookie='capgo_offer_sync=1; path=/; max-age=15; samesite=lax'+sec}catch(e){}}location.reload()}}else if(u){var o=u.searchParams.get('offer');if(o!=='trial_card'&&o!=='direct'){if(hasCookie&&hasAff){try{document.cookie='capgo_offer_sync=1; path=/; max-age=15; samesite=lax'+sec}catch(e){}}else if(!hasCookie){for(var j=0;j<aff.length;j++)u.searchParams.delete(aff[j])}u.searchParams.set('offer','trial_card');location.replace(u.toString())}}})()</script>`

function isOfferFresh(capturedAt: unknown, now: number): boolean {
  if (typeof capturedAt !== 'string') return false
  const captured = Date.parse(capturedAt)
  if (!Number.isFinite(captured)) return false
  const age = now - captured
  return age > -OFFER_CLOCK_SKEW_MS && age < ATTRIBUTION_MAX_AGE_MS
}

function readAttributionCookieOffer(cookieHeader: string | null, now: number): boolean {
  if (!cookieHeader) return false
  const prefix = `${ATTRIBUTION_COOKIE_NAME}=`
  for (const rawPart of cookieHeader.split(';')) {
    const part = rawPart.trim()
    if (!part.startsWith(prefix)) continue
    try {
      const parsed = JSON.parse(decodeURIComponent(part.slice(prefix.length))) as { offer?: unknown; offer_at?: unknown }
      if (!parsed || typeof parsed !== 'object') return false
      return typeof parsed.offer === 'string' && PAID_OFFERS.has(parsed.offer) && isOfferFresh(parsed.offer_at, now)
    } catch {
      return false
    }
  }
  return false
}

/** True when the request should receive the paid-ad card-required trial copy instead of the standard no-card trial copy. */
export function isPaidOfferRequest(request: Request, now = Date.now()): boolean {
  const url = new URL(request.url)
  const normalizedPath = splitLocalePath(url.pathname).path.toLowerCase()
  if (normalizedPath === '/why' || normalizedPath.startsWith('/why/')) return true

  const queryOffer = url.searchParams.get('offer')
  if (queryOffer !== null && PAID_OFFERS.has(queryOffer)) return true

  return readAttributionCookieOffer(request.headers.get('cookie'), now)
}

/**
 * Strips the inactive offer span (`[data-direct-copy]` or `[data-trial-copy]`) at the edge
 * so browsers, crawlers, scrapers, and LLMs receive only one coherent trial offer in raw HTML.
 *
 * Translation origin fetches (`X-Capgo-Translation-Origin`) pass through untouched so both
 * variants stay translated and cached in R2 without mass regeneration.
 */
export function withOfferCopy(request: Request, response: Response, now = Date.now()): Response {
  if (request.method !== 'GET') return response
  if (response.status !== 200) return response
  if (!response.headers.get('content-type')?.toLowerCase().includes('text/html')) return response
  if (request.headers.has('X-Capgo-Translation-Origin')) return response

  const Rewriter = (globalThis as { HTMLRewriter?: OfferHtmlRewriterConstructor }).HTMLRewriter
  if (!Rewriter) return response

  const headers = new Headers(response.headers)
  headers.delete('Content-Length')
  headers.delete('ETag')
  if (!headers.get('Cache-Control')?.toLowerCase().includes('no-store')) {
    headers.set('Cache-Control', 'private, no-store')
  }

  const rewriter = isPaidOfferRequest(request, now)
    ? new Rewriter()
        .on('html', {
          element(el) {
            el.setAttribute('data-offer', 'direct')
            el.setAttribute('data-offer-mode', 'direct')
          },
        })
        .on('[data-trial-copy]', {
          element(el) {
            el.remove()
          },
        })
    : new Rewriter()
        .on('html', {
          element(el) {
            el.setAttribute('data-offer-mode', 'trial')
          },
        })
        .on('head', {
          element(el) {
            el.append(TRIAL_OFFER_GUARD_SCRIPT, { html: true })
          },
        })
        .on('[data-direct-copy]', {
          element(el) {
            el.remove()
          },
        })

  return rewriter.transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }))
}
