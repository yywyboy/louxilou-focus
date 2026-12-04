<script setup lang="ts">
import { ref, watch, nextTick, onUnmounted } from 'vue'
import { gsap } from 'gsap'
import { morphGrow, morphShrink } from '../composables/useMorph'
import { useSettingsStore, type ThemeMode, type WallpaperMode, type ShortcutMode } from '../stores/settings'

const props = defineProps<{ open: boolean; origin?: HTMLElement | null }>()
const emit = defineEmits<{ close: [] }>()

const settings = useSettingsStore()
const customUrlInput = ref(settings.customWallpaper)

const visible = ref(false)
const panelRef = ref<HTMLElement>()
const backdropRef = ref<HTMLElement>()

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && visible.value) {
    e.stopPropagation()
    emit('close')
  }
}

onUnmounted(() => document.removeEventListener('keydown', onKeydown))

/** 变形原点：仅接受真实元素，取不到时回查按钮，保证变形一定有起点 */
function resolveOrigin(): HTMLElement | null {
  if (props.origin instanceof HTMLElement) return props.origin
  return document.querySelector<HTMLElement>('.customize-btn')
}

function playOpen(panel: HTMLElement, origin: HTMLElement | null) {
  try {
    if (origin) {
      morphGrow(origin, panel)
      // 按钮溶出：视觉上「按钮变成了卡片」
      gsap.to(origin, { opacity: 0, scale: 0.88, duration: 0.2, ease: 'power2.out' })
    } else {
      gsap.fromTo(
        panel,
        { opacity: 0, y: 16, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: 'power3.out' },
      )
    }
  } catch {
    // 形变失败也要保证可见：退化为普通淡入
    gsap.fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.25 })
    if (origin) gsap.set(origin, { opacity: 1, scale: 1, clearProps: 'all' })
  }
}

watch(
  () => props.open,
  (v) => {
    if (v) {
      visible.value = true
      document.addEventListener('keydown', onKeydown)
      nextTick(() => {
        if (!visible.value) return
        const panel = panelRef.value
        const origin = resolveOrigin()
        if (backdropRef.value) {
          gsap.fromTo(backdropRef.value, { opacity: 0 }, { opacity: 1, duration: 0.25 })
        }
        if (panel) playOpen(panel, origin)
      })
    } else {
      document.removeEventListener('keydown', onKeydown)
      const panel = panelRef.value
      const origin = resolveOrigin()
      const done = () => {
        visible.value = false
      }
      if (backdropRef.value) gsap.to(backdropRef.value, { opacity: 0, duration: 0.22 })
      if (panel && origin) {
        morphShrink(panel, origin, 0.28, done)
        gsap.to(origin, { opacity: 1, scale: 1, duration: 0.24, ease: 'power2.out', delay: 0.1 })
      } else if (panel) {
        gsap.to(panel, { opacity: 0, y: 12, duration: 0.22, onComplete: done })
      } else {
        done()
      }
    }
  },
)

const themeOptions: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
]

const wallpaperOptions: { value: WallpaperMode; label: string }[] = [
  { value: 'photo', label: '默认壁纸' },
  { value: 'gradient', label: '极简渐变' },
  { value: 'pure', label: '纯净单色' },
  { value: 'custom', label: '自定义' },
]

const shortcutModeOptions: { value: ShortcutMode; label: string }[] = [
  { value: 'off', label: '关闭' },
  { value: 'always', label: '常驻' },
  { value: 'on-demand', label: '点击弹出' },
]

function applyCustomUrl() {
  const url = customUrlInput.value.trim()
  if (!url) return
  settings.customWallpaper = url
  settings.wallpaperMode = 'custom'
}

function onFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      settings.customWallpaper = reader.result
      customUrlInput.value = ''
      settings.wallpaperMode = 'custom'
    }
  }
  reader.readAsDataURL(file)
}
</script>

<template>
  <Teleport to="body">
      <div v-if="visible" ref="backdropRef" class="settings-backdrop" @click.self="emit('close')">
        <aside ref="panelRef" class="settings-panel">
        <header class="settings-header">
          <h2>自定义此页</h2>
          <button type="button" class="close-btn" title="关闭" @click="emit('close')">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div class="settings-body">
          <section class="section">
            <h3>外观主题</h3>
            <div class="segmented">
              <button
                v-for="opt in themeOptions"
                :key="opt.value"
                type="button"
                class="seg-btn"
                :class="{ active: settings.theme === opt.value }"
                @click="settings.theme = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
          </section>

          <section class="section">
            <h3>背景风格</h3>
            <div class="segmented">
              <button
                v-for="opt in wallpaperOptions"
                :key="opt.value"
                type="button"
                class="seg-btn"
                :class="{ active: settings.wallpaperMode === opt.value }"
                @click="settings.wallpaperMode = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>

            <div v-if="settings.wallpaperMode === 'custom'" class="custom-bg">
              <div class="url-row">
                <input
                  v-model="customUrlInput"
                  type="url"
                  placeholder="输入图片 URL..."
                  @keydown.enter="applyCustomUrl"
                />
                <button type="button" class="btn-small" @click="applyCustomUrl">应用</button>
              </div>
              <label class="upload-btn">
                <span>或选择本地图片</span>
                <input type="file" accept="image/*" hidden @change="onFileChange" />
              </label>
            </div>
          </section>

          <section class="section">
            <h3>快捷方式</h3>
            <div class="segmented">
              <button
                v-for="opt in shortcutModeOptions"
                :key="opt.value"
                type="button"
                class="seg-btn"
                :class="{ active: settings.shortcutMode === opt.value }"
                @click="settings.shortcutMode = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
            <button type="button" class="link-btn" @click="settings.resetShortcuts">
              恢复默认快捷方式
            </button>
          </section>

          <section class="section">
            <div class="row-between">
              <h3>搜索历史 ({{ settings.searchHistory.length }})</h3>
              <button
                v-if="settings.searchHistory.length"
                type="button"
                class="link-btn danger"
                @click="settings.clearHistory"
              >
                清空
              </button>
            </div>
            <div v-if="settings.searchHistory.length" class="history-list">
              <span v-for="item in settings.searchHistory" :key="item" class="history-chip">
                {{ item }}
                <button type="button" @click="settings.removeHistory(item)">×</button>
              </span>
            </div>
            <p v-else class="empty-tip">暂无搜索历史</p>
          </section>
        </div>
      </aside>
      </div>
  </Teleport>
</template>

<style scoped>
.settings-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.28);
}

.settings-panel {
  /* 居中小卡片：由自定义按钮变形而来 */
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(380px, 92vw);
  height: max-content;
  max-height: 86vh;
  overflow-y: auto;
  border-radius: 20px;
  background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid var(--glass-border);
  color: var(--ink);
  display: flex;
  flex-direction: column;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.25), 0 8px 20px rgba(0, 0, 0, 0.12);
}

.settings-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px;
  border-bottom: 1px solid var(--border);
}

.settings-header h2 {
  font-size: 16px;
  font-weight: 600;
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-dim);
}

.close-btn:hover {
  background: var(--bg-hover);
  color: var(--ink);
}

.settings-body {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.section h3 {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-dim);
  margin-bottom: 10px;
}

.segmented {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(70px, 1fr));
  gap: 6px;
  padding: 4px;
  border-radius: 12px;
  background: var(--bg-hover);
}

.seg-btn {
  padding: 7px 8px;
  border-radius: 8px;
  font-size: 12px;
  color: var(--ink-dim);
  transition: background-color 0.18s ease, color 0.18s ease;
}

.seg-btn.active {
  background: var(--bg);
  color: var(--ink);
  font-weight: 500;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
}

.custom-bg {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.url-row {
  display: flex;
  gap: 8px;
}

.url-row input {
  flex: 1;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--ink);
  font-size: 12px;
}

.btn-small {
  padding: 0 12px;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font-size: 12px;
}

.upload-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px dashed var(--border);
  font-size: 12px;
  color: var(--ink-dim);
  cursor: pointer;
}

.upload-btn:hover {
  border-color: var(--accent);
  color: var(--ink);
}

.row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.row-between h3 {
  margin-bottom: 0;
}

.toggle {
  width: 40px;
  height: 22px;
  border-radius: 999px;
  background: var(--ink-ghost);
  padding: 2px;
  transition: background-color 0.2s ease;
  display: flex;
  align-items: center;
}

.toggle.on {
  background: var(--accent);
}

.toggle-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.2s ease;
}

.toggle.on .toggle-thumb {
  transform: translateX(18px);
}

.link-btn {
  margin-top: 8px;
  font-size: 12px;
  color: var(--accent);
}

.link-btn.danger {
  margin-top: 0;
  color: #ff453a;
}

.history-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.history-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--bg-hover);
  font-size: 12px;
  color: var(--ink);
}

.history-chip button {
  font-size: 14px;
  line-height: 1;
  color: var(--ink-dim);
}

.empty-tip {
  margin-top: 8px;
  font-size: 12px;
  color: var(--ink-ghost);
}

/* 开合动画由 GSAP 变形驱动（见 useMorph）；背景不预置透明，
   保证即使动画异常卡片也可见 */
</style>
