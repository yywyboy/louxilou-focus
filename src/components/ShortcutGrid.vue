<script setup lang="ts">
import { ref, watch } from 'vue'
import { useSettingsStore } from '../stores/settings'

const settings = useSettingsStore()

const showAddModal = ref(false)
const newName = ref('')
const newUrl = ref('')
const gridRef = ref<HTMLElement>()

// ---- Dock 栏放大（桌面悬停设备）----
const hoverable = typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches

interface DockItem {
  el: HTMLElement
  top: number
  h: number
}
let dockItems: DockItem[] = []

function cacheDockItems() {
  const root = gridRef.value
  if (!root) return
  dockItems = Array.from(root.querySelectorAll<HTMLElement>('.shortcut-item')).map((el) => ({
    el,
    top: el.offsetTop,
    h: el.offsetHeight,
  }))
}

function onDockMove(e: MouseEvent) {
  if (!hoverable) return
  const root = gridRef.value
  if (!root) return
  if (!dockItems.length) cacheDockItems()
  const rootTop = root.getBoundingClientRect().top
  const y = e.clientY
  for (const it of dockItems) {
    const center = rootTop + it.top + it.h / 2 - root.scrollTop
    const edgeDist = Math.abs(y - center) - it.h / 2
    const t = edgeDist <= 0 ? 1 : Math.max(0, 1 - edgeDist / 260)
    if (t <= 0) {
      if (it.el.style.transform) it.el.style.transform = ''
      continue
    }
    // 靠近的图标放大，并向远离光标方向推开邻居（Dock 手感）
    const scale = 1 + 0.5 * t
    const shift = (center - y) * 0.16 * t
    it.el.style.transform = `translateY(${shift.toFixed(1)}px) scale(${scale.toFixed(3)})`
  }
}

function onDockLeave() {
  for (const it of dockItems) it.el.style.transform = ''
}

// 增删快捷方式后缓存失效
watch(
  () => settings.shortcuts.length,
  () => {
    dockItems = []
  },
)

function getFavicon(url: string): string {
  try {
    const domain = new URL(url).hostname
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
  } catch {
    return ''
  }
}

function getInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?'
}

function openAdd() {
  newName.value = ''
  newUrl.value = ''
  showAddModal.value = true
}

function submitAdd() {
  if (!newUrl.value.trim()) return
  settings.addShortcut(newName.value, newUrl.value)
  showAddModal.value = false
}

function onImgError(e: Event) {
  const img = e.target as HTMLImageElement
  img.style.display = 'none'
  const fallback = img.nextElementSibling as HTMLElement | null
  if (fallback) fallback.style.display = 'flex'
}
</script>

<template>
  <div
    v-if="settings.shortcutMode !== 'off'"
    ref="gridRef"
    class="shortcut-grid"
    @mousemove="onDockMove"
    @mouseleave="onDockLeave"
  >
    <a
      v-for="item in settings.shortcuts"
      :key="item.id"
      class="shortcut-item"
      :href="item.url"
      target="_blank"
      rel="noopener noreferrer"
    >
      <button
        type="button"
        class="shortcut-remove"
        title="移除快捷方式"
        @click.prevent.stop="settings.removeShortcut(item.id)"
      >
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2">
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      </button>
      <div class="shortcut-icon">
        <img :src="getFavicon(item.url)" :alt="item.name" @error="onImgError" />
        <span class="shortcut-fallback">{{ getInitial(item.name) }}</span>
      </div>
      <span class="shortcut-name">{{ item.name }}</span>
    </a>

    <button type="button" class="shortcut-item shortcut-add" @click="openAdd">
      <div class="shortcut-icon shortcut-icon--add">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </div>
      <span class="shortcut-name">添加快捷方式</span>
    </button>
  </div>

  <Teleport to="body">
    <Transition name="modal">
      <div v-if="showAddModal" class="modal-backdrop" @click.self="showAddModal = false">
        <div class="modal-card">
        <h3 class="modal-title">添加快捷方式</h3>
        <form class="modal-form" @submit.prevent="submitAdd">
          <label class="field">
            <span>名称</span>
            <input v-model="newName" type="text" placeholder="例如：GitHub" maxlength="20" />
          </label>
          <label class="field">
            <span>网址</span>
            <input v-model="newUrl" type="text" placeholder="例如：https://github.com" required />
          </label>
          <div class="modal-actions">
            <button type="button" class="btn-secondary" @click="showAddModal = false">取消</button>
            <button type="submit" class="btn-primary">完成</button>
          </div>
        </form>
      </div>
    </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.shortcut-grid {
  /* 桌面：左侧竖栏 */
  position: fixed;
  left: 16px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  max-height: 88vh;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 6px;
  z-index: 10;
  scrollbar-width: none;
  /* 裁切边缘柔化：内容滚动至视窗边缘时渐隐 */
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 18px, #000 calc(100% - 24px), transparent 100%);
  mask-image: linear-gradient(to bottom, transparent 0, #000 18px, #000 calc(100% - 24px), transparent 100%);
}

.shortcut-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px 6px;
  border-radius: 14px;
  text-decoration: none;
  color: var(--ink);
  transition: background-color 0.2s ease, transform 0.2s ease;
}

.shortcut-item:hover {
  background: var(--glass-hover);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  transform: translateY(-2px);
}

@media (max-width: 640px) {
  /* 移动端：跟随搜索栏的三列网格 */
  .shortcut-grid {
    position: static;
    transform: none;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    justify-content: center;
    gap: 8px 12px;
    width: min(560px, 92vw);
    margin: 20px auto 0;
    max-height: none;
    overflow: visible;
    padding: 0;
  }
}

.shortcut-remove {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-glass);
  color: var(--ink-dim);
  opacity: 0;
  transition: opacity 0.18s ease, background-color 0.18s ease, color 0.18s ease;
}

.shortcut-item:hover .shortcut-remove {
  opacity: 1;
}

.shortcut-remove:hover {
  background: var(--accent);
  color: #fff;
}

.shortcut-icon {
  position: relative;
  width: 58px;
  height: 58px;
  border-radius: 50%;
  /* 双层玻璃：顶部高光渐变 + 玻璃底 */
  background:
    linear-gradient(160deg, rgba(255, 255, 255, 0.32) 0%, rgba(255, 255, 255, 0.05) 46%, rgba(255, 255, 255, 0.16) 100%),
    var(--bg-glass);
  border: 1px solid rgba(255, 255, 255, 0.38);
  backdrop-filter: blur(18px) saturate(180%);
  -webkit-backdrop-filter: blur(18px) saturate(180%);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.5),
    inset 0 -8px 14px rgba(255, 255, 255, 0.14),
    0 8px 20px rgba(0, 0, 0, 0.18);
  transition: box-shadow 0.2s ease;
}

/* 悬停光环 */
.shortcut-item:hover .shortcut-icon {
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.55),
    inset 0 -8px 14px rgba(255, 255, 255, 0.16),
    0 12px 28px rgba(0, 0, 0, 0.24),
    0 0 0 2px rgba(255, 255, 255, 0.35);
}

.shortcut-icon img {
  width: 28px;
  height: 28px;
  object-fit: contain;
  border-radius: 5px;
}

.shortcut-fallback {
  display: none;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: 22px;
  font-weight: 600;
  /* 白字+深影：在亮/暗玻璃面上都可读 */
  color: #fff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5), 0 0 8px rgba(0, 0, 0, 0.35);
}

.shortcut-icon--add {
  color: var(--ink);
}

.shortcut-name {
  font-size: 12px;
  line-height: 1.2;
  max-width: 84px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ink);
  /* 照片背景上文字随主题描一圈光晕：亮色配白晕、暗色配黑晕，任何壁纸下都可读 */
  text-shadow: 0 0 3px var(--bg), 0 0 8px var(--bg), 0 1px 2px var(--bg);
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.modal-card {
  width: min(380px, 100%);
  background: var(--bg-glass);
  backdrop-filter: blur(28px);
  -webkit-backdrop-filter: blur(28px);
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 22px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);
  color: var(--ink);
}

.modal-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 16px;
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-dim);
}

.field input {
  width: 100%;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--ink);
  font-size: 14px;
}

.field input:focus {
  border-color: var(--accent);
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 6px;
}

.btn-secondary,
.btn-primary {
  padding: 8px 16px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
}

.btn-secondary {
  background: var(--bg-hover);
  color: var(--ink);
}

.btn-primary {
  background: var(--accent);
  color: #fff;
}

/* 弹窗开合动画 */
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.25s ease;
}

.modal-enter-active .modal-card,
.modal-leave-active .modal-card {
  transition: transform 0.28s var(--ease), opacity 0.25s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .modal-card,
.modal-leave-to .modal-card {
  transform: translateY(12px) scale(0.97);
  opacity: 0;
}
</style>
