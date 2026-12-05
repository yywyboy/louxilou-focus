import { ref, onUnmounted } from 'vue'
import type { Engine } from '../stores/engines'

// 同域代理：开发由 Vite 中间件提供、生产由 Pages Functions 提供；均路由 /api/suggest
const PROXY_URL = import.meta.env.VITE_SUGGEST_PROXY || '/api/suggest'

// 跨组件共享的建议缓存（LRU 风格，最多 100 条）
const suggestionCache = new Map<string, string[]>()
const CACHE_MAX = 100

function cacheSet(key: string, value: string[]) {
  if (suggestionCache.size >= CACHE_MAX) {
    const firstKey = suggestionCache.keys().next().value
    if (firstKey !== undefined) suggestionCache.delete(firstKey)
  }
  suggestionCache.set(key, value)
}

/** 健壮的 JSONP / JSON 解析 */
function parseResponse(data: string): string[] {
  // 尝试直接 JSON 解析
  try {
    const parsed = JSON.parse(data)
    return extractSuggestions(parsed)
  } catch {
    // 不是标准 JSON，尝试 JSONP
  }

  // JSONP: callback({...}) 或 callback([...])，回调名可含点（如 window.baidu.sug）
  const match = data.match(/^[\w$.]+\s*\((.+)\)\s*;?\s*$/s)
  if (match) {
    try {
      const parsed = JSON.parse(match[1])
      return extractSuggestions(parsed)
    } catch {
      // JSONP 解析失败
    }
  }

  return []
}

function extractSuggestions(parsed: unknown): string[] {
  if (!parsed || typeof parsed !== 'object') return []

  // Google 格式: [query, [suggestions...]]
  if (Array.isArray(parsed) && parsed.length >= 2 && Array.isArray(parsed[1])) {
    return (parsed[1] as unknown[]).filter((s): s is string => typeof s === 'string').slice(0, 6)
  }

  // DuckDuckGo 格式: [{ phrase: string }]
  if (Array.isArray(parsed) && parsed.some((it) => (it as { phrase?: unknown })?.phrase)) {
    return (parsed as { phrase?: unknown }[])
      .map((it) => it?.phrase)
      .filter((s): s is string => typeof s === 'string')
      .slice(0, 6)
  }

  const obj = parsed as Record<string, unknown>

  // Baidu 格式: { g: [{ q: string }] }（当前接口）或 { s: [...] }（旧版）
  if (Array.isArray(obj.g)) {
    return (obj.g as unknown[])
      .map((it) => (typeof it === 'string' ? it : (it as Record<string, unknown>)?.q))
      .filter((s): s is string => typeof s === 'string' && s.length > 0)
      .slice(0, 6)
  }
  if (Array.isArray(obj.s)) {
    return (obj.s as unknown[]).filter((s): s is string => typeof s === 'string').slice(0, 6)
  }

  // Bilibili 格式: { result: { tag: [{ value: ... }] } }
  if (obj.result && typeof obj.result === 'object') {
    const result = obj.result as Record<string, unknown>
    if (Array.isArray(result.tag)) {
      return (result.tag as Record<string, unknown>[])
        .map((t) => (t.value || t.term) as string)
        .filter(Boolean)
        .slice(0, 6)
    }
  }

  return []
}

/** 代理不可用时的 JSONP 兜底（目前仅百度开放 JSONP） */
function fetchJsonpFallback(q: string, engine: Engine, signal: AbortSignal): Promise<string[]> {
  if (engine.id !== 'baidu') return Promise.resolve([])
  return new Promise((resolve, reject) => {
    const cbName = `__focus_sug_${Math.random().toString(36).slice(2)}`
    const script = document.createElement('script')
    const timer = window.setTimeout(() => {
      cleanup()
      reject(new Error('jsonP timeout'))
    }, 4000)

    function cleanup() {
      window.clearTimeout(timer)
      script.remove()
      delete (window as unknown as Record<string, unknown>)[cbName]
    }

    const onAbort = () => {
      cleanup()
      reject(new Error('aborted'))
    }
    signal.addEventListener('abort', onAbort, { once: true })

    ;(window as unknown as Record<string, unknown>)[cbName] = (data: unknown) => {
      signal.removeEventListener('abort', onAbort)
      cleanup()
      resolve(extractSuggestions(data))
    }

    script.src = `https://suggestion.baidu.com/su?wd=${encodeURIComponent(q)}&cb=${cbName}`
    script.onerror = () => {
      signal.removeEventListener('abort', onAbort)
      cleanup()
      reject(new Error('jsonP error'))
    }
    document.head.appendChild(script)
  })
}

export function useSuggestions() {
  const suggestions = ref<string[]>([])
  const loading = ref(false)
  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let abortCtrl: AbortController | null = null

  async function fetchSuggestions(q: string, engine: Engine) {
    if (!engine.suggestUrl) {
      suggestions.value = []
      return
    }

    const cacheKey = `${engine.id}:${q}`
    const cached = suggestionCache.get(cacheKey)
    if (cached) {
      suggestions.value = cached
      return
    }

    abortCtrl?.abort()
    abortCtrl = new AbortController()
    loading.value = true

    const url = `${PROXY_URL}?engine=${engine.id}&q=${encodeURIComponent(q)}`

    try {
      const res = await fetch(url, { signal: abortCtrl.signal })
      const text = res.ok ? await res.text() : ''
      // 站点 SPA 回退会把 /api/suggest 也回成 HTML，此时走兜底
      const looksHtml = text.trimStart().startsWith('<')
      const result = res.ok && !looksHtml ? parseResponse(text) : []
      if (result.length > 0) {
        suggestions.value = result
        cacheSet(cacheKey, result)
        return
      }
      if (abortCtrl.signal.aborted) return
      const fallback = await fetchJsonpFallback(q, engine, abortCtrl.signal)
      if (fallback.length > 0) {
        suggestions.value = fallback
        cacheSet(cacheKey, fallback)
      } else {
        suggestions.value = []
      }
    } catch {
      // AbortError 时保持现有建议
      if (!(abortCtrl?.signal.aborted)) {
        const fallback = await fetchJsonpFallback(q, engine, abortCtrl.signal).catch(() => [] as string[])
        suggestions.value = fallback
        if (fallback.length > 0) cacheSet(cacheKey, fallback)
      }
    } finally {
      loading.value = false
    }
  }

  function debouncedFetch(q: string, engine: Engine, delay = 300) {
    if (debounceTimer) clearTimeout(debounceTimer)
    if (!q.trim()) {
      suggestions.value = []
      return
    }
    debounceTimer = setTimeout(() => fetchSuggestions(q, engine), delay)
  }

  function clear() {
    suggestions.value = []
    if (debounceTimer) clearTimeout(debounceTimer)
    abortCtrl?.abort()
  }

  onUnmounted(() => {
    if (debounceTimer) clearTimeout(debounceTimer)
    abortCtrl?.abort()
  })

  return { suggestions, loading, fetchSuggestions, debouncedFetch, clear }
}
