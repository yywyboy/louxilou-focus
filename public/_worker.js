/**
 * Cloudflare Pages 高级模式入口：处理 /api/suggest，其余走静态资源。
 * 放在 public/ 会被 Vite 拷进 dist/，Git 集成部署即可带上。
 */
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const SUGGEST_URLS = {
  google: 'https://suggestqueries.google.com/complete/search?client=firefox&q=',
  bing: 'https://api.bing.com/osjson.aspx?query=',
  baidu: 'https://suggestion.baidu.com/su?json=1&wd=',
  bilibili: 'https://s.search.bilibili.com/main/suggest?term=',
  duckduckgo: 'https://duckduckgo.com/ac/?q=',
}

function stripJsonp(text) {
  const trimmed = text.trim()
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return trimmed
  const m = trimmed.match(/^[\w$.]+\s*\((.+)\)\s*;?\s*$/s)
  return m ? m[1] : trimmed
}

async function handleSuggest(url) {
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/suggest') {
      return handleSuggest(url)
    }
    return env.ASSETS.fetch(request)
  },
}
