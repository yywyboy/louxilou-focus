<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import {
  useSettingsStore,
  type Shortcut,
  type ShortcutEntry,
  type ShortcutFolder,
} from '../stores/settings'

const settings = useSettingsStore()

/** 固定在区域开头的快捷方式：始终置顶、不可移除、不可拖动 */
const pinnedShortcuts: Shortcut[] = [
  { id: 'pinned-louxilou', name: '楼西楼 louxilou', url: 'https://louxilou.com.cn/' },
  { id: 'pinned-louxilou-radio', name: '楼西楼 louxilou radio', url: 'https://radio.louxilou.com.cn/' },
]

const showAddModal = ref(false)
const newName = ref('')
const newUrl = ref('')
const gridRef = ref<HTMLElement>()

// ---- Dock 栏放大（仅宽屏 + 悬停设备；移动端布局禁用）----
const dockMql =
  typeof window !== 'undefined' ? window.matchMedia('(hover: hover) and (min-width: 641px)') : null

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
  if (!dockMql?.matches || drag.value) return
  const root = gridRef.value
  if (!root) return
  if (!dockItems.length) cacheDockItems()
  const rootTop = root.getBoundingClientRect().top
  const y = e.clientY
  for (const it of dockItems) {
    const center = rootTop + it.top + it.h / 2 - root.scrollTop
    const edgeDist = Math.abs(y - center) - it.h / 2
    const t = edgeDist <= 0 ? 1 : Math.max(0, 1 - edgeDist / 500)
    if (t <= 0) {
      if (it.el.style.transform) it.el.style.transform = ''
      continue
    }
    // 远距离即可感知光标靠近：范围大、幅度小，避免放大幅度过大冲出边界
    const scale = 1 + 0.3 * t
    const shift = (center - y) * 0.1 * t
    it.el.style.transform = `translateY(${shift.toFixed(1)}px) scale(${scale.toFixed(3)})`
  }
}

function onDockLeave() {
  for (const it of dockItems) it.el.style.transform = ''
}

// 增删快捷方式后缓存失效
watch(
  () => settings.entries.length,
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

function onImgError(e: Event) {
  const img = e.target as HTMLImageElement
  img.style.display = 'none'
  const fallback = img.nextElementSibling as HTMLElement | null
  if (fallback) fallback.style.display = 'flex'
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

// ---- 长按拖拽排序 / 拖到一起成组 ----
interface DragState {
  id: string
  fromIndex: number
  el: HTMLElement
  startX: number
  startY: number
  grabX: number
  grabY: number
  targetIndex: number
  hoverId: string | null
  mergeId: string | null
}
const drag = ref<DragState | null>(null)
let pressTimer: ReturnType<typeof setTimeout> | null = null
let dwellTimer: ReturnType<typeof setTimeout> | null = null
let pending: { e: PointerEvent; index: number; entry: ShortcutEntry; el: HTMLElement } | null = null
let suppressClick = false

function onItemPointerDown(e: PointerEvent, index: number, entry: ShortcutEntry) {
  if (entry.id.startsWith('pinned-')) return
  if (typeof e.button === 'number' && e.button !== 0) return
  const el = e.currentTarget as HTMLElement
  pending = { e, index, entry, el }
  // 拖拽未开始前的松手 = 普通点击，取消长按，避免幽灵拖拽
  window.addEventListener('pointerup', onPressRelease, { once: true })
  window.addEventListener('pointercancel', onPressRelease, { once: true })
  pressTimer = setTimeout(() => {
    pressTimer = null
    if (pending) startDrag(pending)
    pending = null
  }, 450)
}

function onPressRelease() {
  if (!drag.value) cancelPress()
}

function cancelPress() {
  if (pressTimer) clearTimeout(pressTimer)
  pressTimer = null
  pending = null
}

function startDrag(p: { index: number; entry: ShortcutEntry; el: HTMLElement; e: PointerEvent }) {
  // 拖拽开始先清掉 Dock 放大的残留变形，保证落点几何准确
  for (const it of dockItems) it.el.style.transform = ''
  const rect = p.el.getBoundingClientRect()
  p.el.style.position = 'fixed'
  p.el.style.left = `${rect.left}px`
  p.el.style.top = `${rect.top}px`
  p.el.style.width = `${rect.width}px`
  p.el.style.height = `${rect.height}px`
  p.el.style.zIndex = '120'
  p.el.style.margin = '0'
  p.el.style.pointerEvents = 'none'
  p.el.style.touchAction = 'none'
  p.el.classList.add('dragging')
  drag.value = {
    id: p.entry.id,
    fromIndex: p.index,
    el: p.el,
    startX: p.e.clientX,
    startY: p.e.clientY,
    grabX: p.e.clientX - rect.left,
    grabY: p.e.clientY - rect.top,
    targetIndex: -1,
    hoverId: null,
    mergeId: null,
  }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragUp)
  window.addEventListener('pointercancel', onDragUp)
}

function onDragMove(e: PointerEvent) {
  const d = drag.value
  if (!d) {
    // 未进入拖拽前的位移视为滚动/点击，取消长按
    if (pending && Math.abs(e.clientX - pending.e.clientX) + Math.abs(e.clientY - pending.e.clientY) > 8) {
      cancelPress()
    }
    return
  }
  e.preventDefault()
  d.el.style.transform = `translate(${e.clientX - d.startX}px, ${e.clientY - d.startY}px) scale(1.06)`

  // 悬停检测 + 落点计算：以「移除拖拽项后的列表」为基准，按指针相对悬停项中心线决定前插/后插
  const under = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
  const tile = under?.closest('.shortcut-item') as HTMLElement | null
  const hoverId = tile?.dataset.entryId ?? null
  d.hoverId = hoverId

  if (dwellTimer) clearTimeout(dwellTimer)
  dwellTimer = null

  if (tile && hoverId && hoverId !== d.id) {
    const others = settings.entries.filter((x) => x.id !== d.id)
    const idx = others.findIndex((x) => x.id === hoverId)
    if (idx >= 0) {
      const tr = tile.getBoundingClientRect()
      d.targetIndex = e.clientY > tr.top + tr.height / 2 ? idx + 1 : idx
    }
    // 指针静止 500ms 视为合入目标（成组）；任何移动都会重置定时
    dwellTimer = setTimeout(() => {
      if (drag.value && drag.value.hoverId === hoverId) drag.value.mergeId = hoverId
    }, 500)
  } else {
    d.targetIndex = -1
    d.mergeId = null
  }
}

function onDragUp() {
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragUp)
  window.removeEventListener('pointercancel', onDragUp)
  cancelPress()
  if (dwellTimer) clearTimeout(dwellTimer)
  dwellTimer = null
  const d = drag.value
  if (!d) return
  drag.value = null
  // 仅吞掉拖拽残留的紧随点击，300ms 后自动失效，避免吃掉用户下一次点击
  suppressClick = true
  setTimeout(() => {
    suppressClick = false
  }, 300)

  if (d.mergeId && d.mergeId !== d.id) {
    settings.groupIntoFolder(d.id, d.mergeId)
  } else if (d.targetIndex >= 0) {
    settings.moveEntry(d.fromIndex, d.targetIndex)
  }
  d.el.classList.remove('dragging')
  d.el.style.position = ''
  d.el.style.left = ''
  d.el.style.top = ''
  d.el.style.width = ''
  d.el.style.height = ''
  d.el.style.zIndex = ''
  d.el.style.margin = ''
  d.el.style.pointerEvents = ''
  d.el.style.touchAction = ''
  d.el.style.transform = ''
}

function onGridClickCapture(e: MouseEvent) {
  if (suppressClick) {
    e.preventDefault()
    e.stopPropagation()
    suppressClick = false
  }
}

// ---- 文件夹视图 ----
const openFolderId = ref<string | null>(null)
const openFolder = computed<ShortcutFolder | null>(() => {
  const id = openFolderId.value
  if (!id) return null
  const found = settings.entries.find((x) => x.id === id)
  return found && found.kind === 'folder' ? (found as ShortcutFolder) : null
})

function openFolderTile(entry: ShortcutEntry) {
  if (entry.kind === 'folder') openFolderId.value = entry.id
}

function closeFolder() {
  openFolderId.value = null
}

function renameFolder(name: string) {
  if (openFolder.value) settings.renameFolder(openFolder.value.id, name)
}

function ungroupOpenFolder() {
  if (!openFolder.value) return
  settings.ungroupFolder(openFolder.value.id)
  openFolderId.value = null
}
</script>

<template>
  <div
    v-if="settings.shortcutMode !== 'off'"
    ref="gridRef"
    class="shortcut-grid"
    @mousedown.stop
    @mousemove="onDockMove"
    @mouseleave="onDockLeave"
    @click.capture="onGridClickCapture"
  >
    <a
      v-for="item in pinnedShortcuts"
      :key="item.id"
      class="shortcut-item"
      :href="item.url"
      target="_blank"
      rel="noopener noreferrer"
    >
      <div class="shortcut-icon">
        <img :src="getFavicon(item.url)" :alt="item.name" @error="onImgError" />
        <span class="shortcut-fallback">{{ getInitial(item.name) }}</span>
      </div>
      <span class="shortcut-name">{{ item.name }}</span>
    </a>

    <template v-for="(entry, i) in settings.entries" :key="entry.id">
      <a
        v-if="entry.kind === 'link'"
        class="shortcut-item"
        :class="{ 'merge-target': drag?.mergeId === entry.id }"
        :data-entry-id="entry.id"
        :href="entry.url"
        target="_blank"
        rel="noopener noreferrer"
        @pointerdown="onItemPointerDown($event, i, entry)"
        @dragstart.prevent
      >
        <button
          type="button"
          class="shortcut-remove"
          title="移除快捷方式"
          @pointerdown.stop
          @click.prevent.stop="settings.removeEntry(entry.id)"
        >
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
        <div class="shortcut-icon">
          <img :src="getFavicon(entry.url)" :alt="entry.name" @error="onImgError" />
          <span class="shortcut-fallback">{{ getInitial(entry.name) }}</span>
        </div>
        <span class="shortcut-name">{{ entry.name }}</span>
      </a>

      <div
        v-else
        class="shortcut-item folder-tile"
        :class="{ 'merge-target': drag?.mergeId === entry.id }"
        :data-entry-id="entry.id"
        role="button"
        :aria-label="`文件夹 ${entry.name}`"
        @pointerdown="onItemPointerDown($event, i, entry)"
        @click="openFolderTile(entry)"
        @dragstart.prevent
      >
        <button
          type="button"
          class="shortcut-remove"
          title="取消文件夹（成员回到顶层）"
          @pointerdown.stop
          @click.stop="settings.ungroupFolder(entry.id)"
        >
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
        <div class="shortcut-icon folder-icon">
          <div class="folder-preview">
            <span v-for="it in (entry as ShortcutFolder).items.slice(0, 4)" :key="it.id" class="folder-cell">
              <img :src="getFavicon(it.url)" :alt="it.name" @error="onImgError" />
              <span class="shortcut-fallback">{{ getInitial(it.name) }}</span>
            </span>
          </div>
        </div>
        <span class="shortcut-name">{{ entry.name }}</span>
      </div>
    </template>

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

  <Teleport to="body">
    <Transition name="modal">
      <div v-if="openFolder" class="modal-backdrop" @click.self="closeFolder">
        <div class="modal-card folder-card">
          <div class="folder-head">
            <input
              class="folder-name"
              :value="openFolder.name"
              maxlength="16"
              aria-label="文件夹名称"
              @change="renameFolder(($event.target as HTMLInputElement).value)"
            />
            <button type="button" class="folder-close" title="关闭" @click="closeFolder">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div class="folder-items">
            <div v-for="it in openFolder.items" :key="it.id" class="folder-item">
              <a class="folder-link" :href="it.url" target="_blank" rel="noopener noreferrer">
                <div class="shortcut-icon">
                  <img :src="getFavicon(it.url)" :alt="it.name" @error="onImgError" />
                  <span class="shortcut-fallback">{{ getInitial(it.name) }}</span>
                </div>
                <span class="shortcut-name">{{ it.name }}</span>
              </a>
              <button
                type="button"
                class="shortcut-remove folder-remove"
                title="移出文件夹"
                @click="settings.removeFromFolder(openFolder.id, it.id)"
              >
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn-secondary" @click="ungroupOpenFolder">取消文件夹</button>
          </div>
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
  /* 上下留出余量：放大/推开时首尾图标不被视窗边缘裁切 */
  padding: 40px 6px;
  z-index: 10;
  scrollbar-width: none;
  /* 裁切边缘柔化：内容滚动至视窗边缘时渐隐 */
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 12px, #000 calc(100% - 24px), transparent 100%);
  mask-image: linear-gradient(to bottom, transparent 0, #000 12px, #000 calc(100% - 24px), transparent 100%);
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
  user-select: none;
  -webkit-user-select: none;
}

/* 拖拽中的条目 */
.shortcut-item.dragging {
  opacity: 0.92;
  transition: none;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.28);
  border-radius: 16px;
}

/* 拖拽合并目标 */
.shortcut-item.merge-target {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

@media (max-width: 640px) {
  /* 移动端：四列网格，总宽与展开后的搜索栏一致 */
  .shortcut-grid {
    position: static;
    transform: none;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    justify-content: center;
    align-content: start;
    gap: 6px;
    width: 100%;
    max-width: 600px;
    margin: 0 auto;
    /* 高度/滚动交给 App.vue 的键盘可视区裁切，这里不再盖掉 */
    padding: 4px 12px 12px;
    box-sizing: border-box;
    -webkit-mask-image: none;
    mask-image: none;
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

/* 悬停底色仅移动端保留（桌面左栏由 Dock 放大提供反馈，避免底框贴边裁切） */
@media (max-width: 640px) {
  .shortcut-item:hover {
    background: var(--glass-hover);
  }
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
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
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
  font-size: 24px;
  font-weight: 700;
  color: var(--ink);
}

/* 文件夹 2×2 成员预览 */
.folder-preview {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 3px;
  width: 42px;
  height: 42px;
}

.folder-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 5px;
  background: color-mix(in srgb, var(--bg-glass) 55%, transparent);
  overflow: hidden;
}

.folder-cell img {
  width: 15px;
  height: 15px;
  border-radius: 3px;
}

.folder-cell .shortcut-fallback {
  font-size: 11px;
  font-weight: 600;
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
}

/* ---- 文件夹面板 ---- */
.folder-card {
  width: min(340px, 100%);
}

.folder-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.folder-name {
  flex: 1;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--ink);
  font-size: 14px;
  font-weight: 600;
}

.folder-name:focus {
  border-color: var(--accent);
}

.folder-close {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-dim);
  background: var(--bg-hover);
}

.folder-items {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-bottom: 8px;
}

.folder-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px 2px;
  border-radius: 12px;
}

.folder-link {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-decoration: none;
  color: var(--ink);
}

.folder-link .shortcut-icon {
  width: 46px;
  height: 46px;
}

.folder-remove {
  top: 2px;
  right: 2px;
}

.folder-remove,
.folder-item:hover .folder-remove {
  opacity: 1;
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
