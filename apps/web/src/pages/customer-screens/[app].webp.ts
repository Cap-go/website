import type { APIRoute } from 'astro'
import { contentStart, renderCustomerScreen } from '../../lib/renderCustomerScreen'

export const prerender = true

export function getStaticPaths() {
  return Object.keys(contentStart).flatMap((slug) =>
    [1, 2].map((index) => ({
      params: { app: slug + '-' + index },
      props: { slug, index },
    })),
  )
}

export const GET: APIRoute = async ({ props }) => {
  const output = await renderCustomerScreen(props.slug, props.index)
  return new Response(new Uint8Array(output), { headers: { 'Content-Type': 'image/webp' } })
}
