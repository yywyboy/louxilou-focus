/**
 * 搜索建议同域代理（Cloudflare Pages Functions）。
 * 路由 /api/suggest?engine=<id>&q=<关键词> —— 与站点同域，
 * 不受 workers.dev 等独立域名的连通性影响，也无需跨域。
 * 逻辑与 worker/index.js、vite.config.ts 的开发代理保持一致。
 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const SUGGEST_URLS: Record<string, string> = {
  google: 'https://suggestqueries.google.com/complete/search?client=firefox&q=',
  bing: 'https://api.bing.com/osjson.aspx?query=',
  baidu: 'https://suggestion.baidu.com/su?json=1&wd=',
  bilibili: 'https://s.search.bilibili.com/main/suggest?term=',
  duckduckgo: 'https://duckduckgo.com/ac/?q=',
}

/** JSONP 剥壳：window.baidu.sug({...}) → {...}；纯 JSON 原样返回 */
function stripJsonp(text: string): string {
  const trimmed = text.trim()
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return trimmed
  const m = trimmed.match(/^[\w$.]+\s*\((.+)\)\s*;?\s*$/s)
  return m ? m[1] : trimmed
}

export const onRequestGet: PagesFunction = async (context) => {
  const url = new URL(context.request.url)
  const engine = url.searchParams.get('engine')
  const q = url.searchParams.get('q')

  if (!engine || !q || !SUGGEST_URLS[engine]) {
    return new Response(JSON.stringify({ error: 'bad_request' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })
  }

  try {
    const res = await fetch(SUGGEST_URLS[engine] + encodeURIComponent(q), {
      headers: { 'User-Agent': UA },
    })
    const buffer = await res.arrayBuffer()
    const contentType = res.headers.get('content-type') || ''
    const text =
      contentType.includes('gbk') || contentType.includes('gb2312')
        ? new TextDecoder('gbk').decode(buffer)
        : new TextDecoder('utf-8').decode(buffer)

    return new Response(stripJsonp(text), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=300',
      },
    })
  } catch {
    return new Response(JSON.stringify({ error: 'upstream_error' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })
  }
}
