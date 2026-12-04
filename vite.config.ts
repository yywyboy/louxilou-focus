import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import https from 'https'
import http from 'http'
import iconv from 'iconv-lite'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const SUGGEST_URLS: Record<string, string> = {
  google: 'https://suggestqueries.google.com/complete/search?client=firefox&q=',
  bing: 'https://api.bing.com/osjson.aspx?query=',
  baidu: 'https://suggestion.baidu.com/su?json=1&wd=',
  bilibili: 'https://s.search.bilibili.com/main/suggest?term=',
  duckduckgo: 'https://duckduckgo.com/ac/?q=',
}

/** 健壮的 JSONP / JSON 解析 */
function parseJsonpOrJson(data: string): string {
  // 尝试直接 JSON 解析（验证是合法 JSON）
  try {
    JSON.parse(data)
    return data
  } catch {
    // 不是标准 JSON，尝试 JSONP
  }

  // JSONP: callback({...}) 或 callback([...])，回调名可含点（如 window.baidu.sug）
  const match = data.match(/^[\w$.]+\s*\((.+)\)\s*;?\s*$/s)
  if (match) {
    try {
      JSON.parse(match[1]) // 验证内部是合法 JSON
      return match[1]
    } catch {
      // JSONP 内部不是合法 JSON
    }
  }

  // 兜底：返回原始数据
  return data
}

function suggestProxy() {
  return {
    name: 'suggest-proxy',
    configureServer(server: { middlewares: { use: (path: string, handler: (req: { url?: string; headers: Record<string, string | string[] | undefined> }, res: { writeHead: (code: number, headers?: Record<string, string>) => void; end: (body: string) => void }) => void) => void } }) {
      server.middlewares.use('/api/suggest', (req, res) => {
        const url = new URL(req.url || '/', `http://${req.headers.host}`)
        const engine = url.searchParams.get('engine')
        const q = url.searchParams.get('q')

        if (!engine || !q || !SUGGEST_URLS[engine]) {
          res.writeHead(400, { 'Content-Type': 'text/plain' })
          res.end('Bad request')
          return
        }

        const target = SUGGEST_URLS[engine] + encodeURIComponent(q)
        console.log(`[suggest] ${engine}: ${target}`)

        const client = target.startsWith('https') ? https : http

        client.get(target, { headers: { 'User-Agent': UA } }, (upstream) => {
          const chunks: Buffer[] = []
          upstream.on('data', (chunk: Buffer) => {
            chunks.push(chunk)
          })
          upstream.on('end', () => {
            const buf = Buffer.concat(chunks)
            const contentType = upstream.headers['content-type'] || ''
            let data: string
            if (contentType.includes('gbk') || contentType.includes('gb2312')) {
              data = iconv.decode(buf, 'gbk')
            } else {
              data = buf.toString('utf-8')
            }

            // 使用健壮的 JSONP 解析
            data = parseJsonpOrJson(data)

            res.writeHead(200, {
              'Content-Type': 'application/json; charset=utf-8',
              'Access-Control-Allow-Origin': '*',
            })
            res.end(data)
          })
        }).on('error', (err: Error) => {
          console.error(`[suggest] ${engine} error:`, err.message)
          res.writeHead(502, { 'Content-Type': 'text/plain' })
          res.end('Upstream error')
        })
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), suggestProxy()],
})
