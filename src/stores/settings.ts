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

/** 顶层可排序条目：普通链接，或包含多个链接的文件夹 */
export interface ShortcutLink extends Shortcut {
  kind: 'link'
}

export interface ShortcutFolder {
  id: string
  kind: 'folder'
  name: string
  items: Shortcut[]
}

export type ShortcutEntry = ShortcutLink | ShortcutFolder

const THEME_KEY = 'focus_theme_mode'
const WALLPAPER_MODE_KEY = 'focus_wallpaper_mode'
const CUSTOM_WALLPAPER_KEY = 'focus_custom_wallpaper'
const ENTRIES_KEY = 'focus_shortcut_entries'
const SHORTCUTS_KEY = 'focus_shortcuts' // 旧平铺列表，仅用于迁移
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

const defaultEntries: ShortcutEntry[] = defaultShortcuts.map((s) => ({ ...s, kind: 'link' }))

function genId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** 读取条目列表；兼容旧的平铺快捷方式存储 */
function loadEntries(): ShortcutEntry[] {
  const raw = localStorage.getItem(ENTRIES_KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as ShortcutEntry[]
      if (Array.isArray(parsed)) return parsed
    } catch {
      /* 落入迁移 */
    }
  }
  return loadJson<Shortcut[]>(SHORTCUTS_KEY, defaultShortcuts).map((s) => ({ ...s, kind: 'link' as const }))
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
  const entries = ref<ShortcutEntry[]>(loadEntries())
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
    entries,
    (val) => {
      localStorage.setItem(ENTRIES_KEY, JSON.stringify(val))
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
    entries.value.push({
      kind: 'link',
      id: genId(),
      name: name.trim() || normalizedUrl,
      url: normalizedUrl,
    })
  }

  function removeEntry(id: string) {
    entries.value = entries.value.filter((e) => e.id !== id)
  }

  /** 拖拽排序：把 from 位置的条目移动到 to 位置 */
  function moveEntry(from: number, to: number) {
    const list = [...entries.value]
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return
    const [item] = list.splice(from, 1)
    list.splice(to, 0, item)
    entries.value = list
  }

  /** 把 source 拖进 target 成组：目标是文件夹则并入，否则新建文件夹 */
  function groupIntoFolder(sourceId: string, targetId: string) {
    const list = [...entries.value]
    const from = list.findIndex((e) => e.id === sourceId)
    if (from < 0) return
    const source = list[from]
    if (source.kind !== 'link') return
    list.splice(from, 1)
    const to = list.findIndex((e) => e.id === targetId)
    if (to < 0) return
    const target = list[to]
    if (target.kind === 'folder') {
      list[to] = { ...target, items: [...target.items, { id: source.id, name: source.name, url: source.url }] }
    } else {
      list[to] = {
        id: genId(),
        kind: 'folder',
        name: '文件夹',
        items: [
          { id: target.id, name: target.name, url: target.url },
          { id: source.id, name: source.name, url: source.url },
        ],
      }
    }
    entries.value = list
  }

  /** 从文件夹移除条目；文件夹空了则一并移除 */
  function removeFromFolder(folderId: string, itemId: string) {
    const list = [...entries.value]
    const fi = list.findIndex((e) => e.id === folderId)
    if (fi < 0 || list[fi].kind !== 'folder') return
    const folder = list[fi] as ShortcutFolder
    const items = folder.items.filter((it) => it.id !== itemId)
    if (items.length === 0) {
      list.splice(fi, 1)
    } else {
      list[fi] = { ...folder, items }
    }
    entries.value = list
  }

  /** 取消文件夹：成员回到顶层原位置 */
  function ungroupFolder(folderId: string) {
    const list = [...entries.value]
    const fi = list.findIndex((e) => e.id === folderId)
    if (fi < 0 || list[fi].kind !== 'folder') return
    const folder = list[fi] as ShortcutFolder
    list.splice(fi, 1, ...folder.items.map((it) => ({ ...it, kind: 'link' as const })))
    entries.value = list
  }

  function renameFolder(folderId: string, name: string) {
    const list = [...entries.value]
    const fi = list.findIndex((e) => e.id === folderId)
    if (fi < 0 || list[fi].kind !== 'folder') return
    list[fi] = { ...(list[fi] as ShortcutFolder), name: name.trim() || '文件夹' }
    entries.value = list
  }

  function resetShortcuts() {
    entries.value = defaultEntries.map((e) => ({ ...e }))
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
    entries,
    searchHistory,
    shortcutMode,
    cycleTheme,
    addShortcut,
    removeEntry,
    moveEntry,
    groupIntoFolder,
    removeFromFolder,
    ungroupFolder,
    renameFolder,
    resetShortcuts,
    addHistory,
    removeHistory,
    clearHistory,
  }
})
