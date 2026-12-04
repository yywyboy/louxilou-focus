import { ref, watch } from 'vue'
import { defineStore } from 'pinia'

export type ThemeMode = 'system' | 'light' | 'dark'
export type WallpaperMode = 'photo' | 'pure' | 'gradient' | 'custom'
export type ShortcutMode = 'off' | 'always' | 'on-demand'

export interface Shortcut {
  id: string
  name: string
  url: string
}

const THEME_KEY = 'focus_theme_mode'
const WALLPAPER_MODE_KEY = 'focus_wallpaper_mode'
const CUSTOM_WALLPAPER_KEY = 'focus_custom_wallpaper'
const SHORTCUTS_KEY = 'focus_shortcuts'
const HISTORY_KEY = 'focus_search_history'
const SHORTCUT_MODE_KEY = 'focus_shortcut_mode'
const SHOW_SHORTCUTS_KEY = 'focus_show_shortcuts' // 旧布尔开关，仅用于迁移

const defaultShortcuts: Shortcut[] = [
  { id: '1', name: 'GitHub', url: 'https://github.com' },
  { id: '2', name: 'B站', url: 'https://www.bilibili.com' },
  { id: '3', name: '知乎', url: 'https://www.zhihu.com' },
  { id: '4', name: 'YouTube', url: 'https://www.youtube.com' },
  { id: '5', name: 'Gmail', url: 'https://mail.google.com' },
  { id: '6', name: 'ChatGPT', url: 'https://chatgpt.com' },
  { id: '7', name: '翻译', url: 'https://translate.google.com' },
  { id: '8', name: 'MDN', url: 'https://developer.mozilla.org' },
]

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** 读取快捷方式显示模式；兼容旧的布尔开关（false → off） */
function loadShortcutMode(): ShortcutMode {
  const raw = localStorage.getItem(SHORTCUT_MODE_KEY) as ShortcutMode | null
  if (raw === 'off' || raw === 'always' || raw === 'on-demand') return raw
  return localStorage.getItem(SHOW_SHORTCUTS_KEY) === 'false' ? 'off' : 'on-demand'
}

export const useSettingsStore = defineStore('settings', () => {
  const theme = ref<ThemeMode>((localStorage.getItem(THEME_KEY) as ThemeMode) || 'system')
  const wallpaperMode = ref<WallpaperMode>(
    (localStorage.getItem(WALLPAPER_MODE_KEY) as WallpaperMode) || 'photo'
  )
  const customWallpaper = ref<string>(localStorage.getItem(CUSTOM_WALLPAPER_KEY) || '')
  const shortcuts = ref<Shortcut[]>(loadJson<Shortcut[]>(SHORTCUTS_KEY, defaultShortcuts))
  const searchHistory = ref<string[]>(loadJson<string[]>(HISTORY_KEY, []))
  // 快捷方式显示模式：关闭 / 常驻 / 点击搜索栏后弹出（默认弹出）
  const shortcutMode = ref<ShortcutMode>(loadShortcutMode())

  function applyTheme(mode: ThemeMode) {
    const root = document.documentElement
    if (mode === 'system') {
      root.removeAttribute('data-theme')
    } else {
      root.setAttribute('data-theme', mode)
    }
  }

  applyTheme(theme.value)

  watch(theme, (val) => {
    localStorage.setItem(THEME_KEY, val)
    applyTheme(val)
  })

  watch(wallpaperMode, (val) => {
    localStorage.setItem(WALLPAPER_MODE_KEY, val)
  })

  watch(customWallpaper, (val) => {
    localStorage.setItem(CUSTOM_WALLPAPER_KEY, val)
  })

  watch(
    shortcuts,
    (val) => {
      localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(val))
    },
    { deep: true }
  )

  watch(
    searchHistory,
    (val) => {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(val))
    },
    { deep: true }
  )

  watch(shortcutMode, (val) => {
    localStorage.setItem(SHORTCUT_MODE_KEY, val)
  })

  function cycleTheme() {
    const order: ThemeMode[] = ['system', 'light', 'dark']
    const next = order[(order.indexOf(theme.value) + 1) % order.length]
    theme.value = next
  }

  function addShortcut(name: string, url: string) {
    const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`
    shortcuts.value.push({
      id: Date.now().toString(36),
      name: name.trim() || normalizedUrl,
      url: normalizedUrl,
    })
  }

  function removeShortcut(id: string) {
    shortcuts.value = shortcuts.value.filter((s) => s.id !== id)
  }

  function resetShortcuts() {
    shortcuts.value = [...defaultShortcuts]
  }

  function addHistory(query: string) {
    const q = query.trim()
    if (!q) return
    searchHistory.value = [q, ...searchHistory.value.filter((item) => item !== q)].slice(0, 8)
  }

  function removeHistory(query: string) {
    searchHistory.value = searchHistory.value.filter((item) => item !== query)
  }

  function clearHistory() {
    searchHistory.value = []
  }

  return {
    theme,
    wallpaperMode,
    customWallpaper,
    shortcuts,
    searchHistory,
    shortcutMode,
    cycleTheme,
    addShortcut,
    removeShortcut,
    resetShortcuts,
    addHistory,
    removeHistory,
    clearHistory,
  }
})
