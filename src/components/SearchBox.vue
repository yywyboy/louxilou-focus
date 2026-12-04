<script setup lang="ts">
import { ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { gsap } from 'gsap'
import { useEnginesStore } from '../stores/engines'
import { useSettingsStore } from '../stores/settings'
import { useSuggestions } from '../composables/useSuggestions'
import { morphGrow, morphShrink } from '../composables/useMorph'
import SearchSuggestions from './SearchSuggestions.vue'

const emit = defineEmits<{ focus: []; blur: []; hover: []; leave: [] }>()

const store = useEnginesStore()
const settingsStore = useSettingsStore()
const { suggestions, debouncedFetch, clear: clearSuggestions } = useSuggestions()

const query = ref('')
const selectedIndex = ref(-1)
const inputRef = ref<HTMLInputElement>()
const barRef = ref<HTMLElement>()
const wrapperRef = ref<HTMLElement>()
const pickerRef = ref<HTMLElement>()
const pickerBackdropRef = ref<HTMLElement>()
const isFocused = ref(false)
const isHovered = ref(false)
const showEngineList = ref(false)
const engineCursor = ref(-1)

let isSwitching = false

// 搜索词变化时获取建议
watch([query, () => store.activeId], () => {
  selectedIndex.value = -1
  debouncedFetch(query.value, store.activeEngine)
  // 输入内容后引擎名让位给文字，动画显隐
  const name = barRef.value?.querySelector('.engine-name') as HTMLElement | null
  if (name) {
    gsap.to(name, {
      opacity: query.value ? 0 : 1,
      duration: 0.25,
      ease: 'power2.out',
      overwrite: 'auto',
    })
  }
})

// ---- 点击外部关闭 ----
function handleClickOutside(e: MouseEvent) {
  if (!isFocused.value) return
  if (wrapperRef.value && !wrapperRef.value.contains(e.target as Node)) {
    doBlur()
  }
}

// ---- 全局键盘监听 ----
function handleGlobalKey(e: KeyboardEvent) {
  if (isFocused.value) return
  if (e.isComposing || e.key === 'Escape') return
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const tag = (e.target as HTMLElement)?.tagName
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
      e.preventDefault()
      query.value += e.key
      doFocus()
    }
  }
}

function handleGlobalEsc(e: KeyboardEvent) {
  if (e.key === 'Escape' && isFocused.value && !e.isComposing) handleEscape(e)
}

/** 分层退出：先收引擎列表，再清建议，最后才失焦 */
function handleEscape(e: KeyboardEvent) {
  e.stopPropagation()
  if (showEngineList.value) {
    collapseEngineList()
  } else if (suggestions.value.length > 0) {
    clearSuggestions()
    selectedIndex.value = -1
  } else {
    doBlur()
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleClickOutside)
  document.addEventListener('keydown', handleGlobalKey)
  document.addEventListener('keydown', handleGlobalEsc)
})
onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside)
  document.removeEventListener('keydown', handleGlobalKey)
  document.removeEventListener('keydown', handleGlobalEsc)
})

// ---- 聚焦 / 失焦 ----
function doFocus() {
  if (isFocused.value) return
  isFocused.value = true
  emit('focus')

  nextTick(() => {
    // 快速失焦后延迟回调必须放弃：否则会在失焦态把引擎图标动画拉起来
    if (!isFocused.value) return
    inputRef.value?.focus()
    const bar = barRef.value
    if (!bar) return

    const engineEl = bar.querySelector('.engine-anim') as HTMLElement
    const engineName = bar.querySelector('.engine-name') as HTMLElement

    gsap.killTweensOf([engineEl, engineName])
    gsap.set(engineEl, { x: -20, opacity: 0 })
    if (engineName) gsap.set(engineName, { opacity: 0 })

    const tl = gsap.timeline()
    tl.to(engineEl, { x: 0, opacity: 1, duration: 0.25, ease: 'power2.out' })
    if (engineName) {
      tl.to(engineName, { opacity: 1, duration: 0.2, ease: 'power2.out' }, 0)
    }
  })
}

function doBlur() {
  isFocused.value = false
  isHovered.value = false
  query.value = ''
  clearSuggestions()
  selectedIndex.value = -1
  collapseEngineList()
  emit('blur')
  inputRef.value?.blur()

  const bar = barRef.value
  if (bar) {
    const engineEl = bar.querySelector('.engine-anim') as HTMLElement
    const engineIcon = bar.querySelector('.engine-icon') as HTMLElement
    const engineName = bar.querySelector('.engine-name') as HTMLElement
    // 快速进出时杀掉在途补间，防止聚焦动画覆盖失焦重置（引擎名卡住）
    gsap.killTweensOf([engineEl, engineIcon, engineName])
    isSwitching = false
    if (engineEl) gsap.set(engineEl, { opacity: 0, x: -20 })
    if (engineIcon) gsap.set(engineIcon, { clearProps: 'all' })
    if (engineName) gsap.set(engineName, { opacity: 0 })
  }
}

defineExpose({ doFocus, doBlur, isFocused })

// ---- 搜索 ----
function onSearch(term?: string) {
  const q = term ?? query.value
  if (!q.trim()) return
  settingsStore.addHistory(q)
  window.open(store.activeEngine.searchUrl + encodeURIComponent(q), '_blank')
}

function selectSuggestion(s: string) {
  query.value = s
  clearSuggestions()
  onSearch(s)
}

// ---- 引擎弹窗：搜索栏变形开合 ----
function toggleEngineList() {
  if (!isFocused.value) doFocus()
  showEngineList.value ? collapseEngineList() : expandEngineList()
}

function expandEngineList() {
  if (showEngineList.value) return
  engineCursor.value = store.activeIndex
  showEngineList.value = true

  const bar = barRef.value
  nextTick(() => {
    if (!showEngineList.value) return
    const picker = pickerRef.value
    if (bar && picker) morphGrow(bar, picker)
    if (bar) gsap.to(bar, { opacity: 0, scale: 0.94, duration: 0.22, ease: 'power2.out' })
    if (pickerBackdropRef.value) {
      gsap.fromTo(pickerBackdropRef.value, { opacity: 0 }, { opacity: 1, duration: 0.22 })
    }
  })
}

function collapseEngineList() {
  if (!showEngineList.value) return
  const bar = barRef.value
  const picker = pickerRef.value
  const done = () => {
    showEngineList.value = false
  }

  if (bar) gsap.to(bar, { opacity: 1, scale: 1, duration: 0.26, ease: 'power2.out' })
  if (pickerBackdropRef.value) {
    gsap.to(pickerBackdropRef.value, { opacity: 0, duration: 0.2 })
  }
  if (bar && picker) {
    morphShrink(picker, bar, 0.26, done)
  } else {
    done()
  }
}

// ---- 引擎切换（原地替换动画） ----
function switchEngine(id: string) {
  if (isSwitching) return
  const bar = barRef.value
  if (!bar) {
    store.setActive(id)
    collapseEngineList()
    return
  }

  const engineIcon = bar.querySelector('.engine-icon') as HTMLElement
  const engineName = bar.querySelector('.engine-name') as HTMLElement
  if (!engineIcon) {
    store.setActive(id)
    collapseEngineList()
    return
  }

  isSwitching = true

  gsap.to([engineIcon, engineName], {
    y: -12,
    opacity: 0,
    duration: 0.15,
    ease: 'power2.in',
    onComplete: () => {
      store.setActive(id)
      nextTick(() => {
        gsap.set([engineIcon, engineName], { y: 12, opacity: 0 })
        gsap.to([engineIcon, engineName], {
          y: 0,
          opacity: 1,
          duration: 0.2,
          ease: 'power2.out',
          onComplete: () => {
            isSwitching = false
          },
        })
      })
    },
  })

  collapseEngineList()
}

// ---- 键盘导航 ----
function onKeyDown(e: KeyboardEvent) {
  // IME 组合输入期间（如中文拼音选词）不拦截按键，Enter/方向键应交给输入法
  if (e.isComposing) return
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (showEngineList.value) {
      engineCursor.value = Math.min(engineCursor.value + 1, store.engines.length - 1)
    } else if (suggestions.value.length > 0) {
      selectedIndex.value = Math.min(selectedIndex.value + 1, suggestions.value.length - 1)
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (showEngineList.value) {
      engineCursor.value = Math.max(engineCursor.value - 1, 0)
    } else {
      selectedIndex.value = Math.max(selectedIndex.value - 1, -1)
    }
  } else if (e.key === 'Enter') {
    e.preventDefault()
    if (showEngineList.value && engineCursor.value >= 0) {
      switchEngine(store.engines[engineCursor.value].id)
    } else if (selectedIndex.value >= 0 && selectedIndex.value < suggestions.value.length) {
      selectSuggestion(suggestions.value[selectedIndex.value])
    } else {
      onSearch()
    }
  } else if (e.key === 'Escape') {
    handleEscape(e)
  } else if (e.altKey && e.key >= '1' && e.key <= '9') {
    e.preventDefault()
    const i = parseInt(e.key) - 1
    if (i < store.engines.length) switchEngine(store.engines[i].id)
  }
}
</script>

<template>
  <div ref="wrapperRef" class="search-wrapper">
    <div
      ref="barRef"
      class="search-bar"
      :class="{
        'is-focused': isFocused,
        'is-hovered': isHovered,
        'is-expanded': showEngineList,
      }"
      @click="doFocus"
      @mouseenter="isHovered = true; emit('hover')"
      @mouseleave="isHovered = false; emit('leave')"
    >
      <!-- 搜索行：始终在顶部 -->
      <div class="search-row">
        <!-- Engine icon + name -->
        <div class="engine-anim">
          <button class="engine-btn" :title="store.activeEngine.name" @mousedown.prevent @click.stop="toggleEngineList">
            <div class="engine-icon" v-html="store.getIcon(store.activeEngine.id)"></div>
          </button>
          <span class="engine-name">{{ store.activeEngine.name }}</span>
        </div>

        <input
          ref="inputRef"
          v-model="query"
          class="search-input"
          role="combobox"
          :placeholder="store.activeEngine.placeholder"
          :aria-label="store.activeEngine.placeholder"
          :aria-expanded="suggestions.length > 0"
          aria-haspopup="listbox"
          @keydown="onKeyDown"
        />

        <button class="search-icon-btn" :class="{ 'is-active': isHovered || isFocused }" @mousedown.prevent @click.stop="onSearch()">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </button>
      </div>

    </div>

    <!-- 引擎选择：搜索栏变形为弹窗 -->
    <Teleport to="body">
      <div
        v-if="showEngineList"
        ref="pickerBackdropRef"
        class="engine-backdrop"
        @mousedown.stop
        @click.self="collapseEngineList()"
      ></div>
      <div v-if="showEngineList" ref="pickerRef" class="engine-picker" role="listbox" aria-label="选择搜索引擎">
        <button
          v-for="(eng, i) in store.engines"
          :key="eng.id"
          class="engine-item"
          :class="{ active: eng.id === store.activeId, 'is-cursor': i === engineCursor }"
          role="option"
          :aria-selected="eng.id === store.activeId"
          @mousedown.stop.prevent
          @click.stop="switchEngine(eng.id)"
        >
          <span class="engine-item-icon" v-html="store.getIcon(eng.id)"></span>
          <span class="engine-item-name">{{ eng.name }}</span>
          <span class="engine-item-key">Alt+{{ i + 1 }}</span>
        </button>
      </div>
    </Teleport>

    <!-- Suggestions dropdown（仍在外部） -->
    <SearchSuggestions
      :suggestions="isFocused && !showEngineList ? suggestions : []"
      :selected-index="selectedIndex"
      @select="selectSuggestion"
      @update:selected-index="(i) => (selectedIndex = i)"
    />
  </div>
</template>

<style scoped>
.search-wrapper {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 600px;
  padding: 0 16px;
}

/* ---- 搜索栏主体 ---- */
.search-bar {
  position: relative;
  width: 250px;
  height: 40px;
  border-radius: 20px;
  background: var(--glass);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 0.5px solid var(--glass-border);
  cursor: text;
  overflow: visible;
  transition:
    width 0.4s var(--ease),
    height 0.35s var(--ease),
    border-radius 0.35s var(--ease),
    background 0.3s var(--ease),
    border-color 0.3s var(--ease);
}

.search-bar.is-expanded {
  z-index: 20;
}

.search-bar.is-hovered {
  width: 100%;
  height: 48px;
  border-radius: 24px;
  background: var(--glass-hover);
}

.search-bar.is-focused {
  width: 100%;
  height: 48px;
  border-radius: 24px;
  background: var(--glass-focus);
  border-color: var(--glass-border-focus);
}

/* ---- 搜索行（固定在顶部） ---- */
.search-row {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 48px;
  display: flex;
  align-items: center;
  transition: height 0.35s var(--ease);
}

/* compact 状态：搜索行跟随 bar 高度 */
.search-bar:not(.is-hovered):not(.is-focused) .search-row {
  height: 40px;
}

.engine-anim {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 3;
  opacity: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  /* 未聚焦时图标不可见，点击应穿透到搜索栏触发聚焦，而不是落在隐形按钮上 */
  pointer-events: none;
}

.search-bar.is-focused .engine-anim {
  pointer-events: auto;
}

.engine-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background 0.15s;
  position: relative;
}

.engine-btn:hover { background: var(--glass-btn-hover); }

.engine-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  will-change: transform, opacity;
  color: var(--glass-icon);
}

.engine-name {
  font-size: 13px;
  color: var(--glass-ink-dim);
  white-space: nowrap;
  pointer-events: none;
  will-change: transform, opacity;
}

.search-input::placeholder {
  color: var(--glass-ink);
  opacity: 0.8;
  font-size: 13px;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
  transition: opacity 0.25s ease, color 0.25s ease;
}

/* 悬停展开时玻璃变亮，占位跟随输入文字色翻深（暗色主题翻浅），避免白字白底 */
.search-bar.is-hovered .search-input::placeholder {
  color: var(--glass-ink-strong);
  opacity: 0.55;
  text-shadow: none;
}

/* 聚焦展开后引擎名已在左侧标识引擎，居中占位删除 */
.search-bar.is-focused .search-input::placeholder {
  opacity: 0;
}

.search-input {
  width: 100%;
  height: 100%;
  background: transparent;
  font-size: 16px;
  text-align: center;
  padding: 0 44px;
  z-index: 1;
  caret-color: transparent;
  color: var(--glass-ink);
}

/* 焦点指示由 .search-bar.is-focused 的背景变化承担，输入框自身不再画一圈轮廓 */
.search-input:focus-visible {
  outline: none;
}

.search-bar.is-focused .search-input {
  color: var(--glass-ink-strong);
  caret-color: var(--glass-ink-strong);
}

.search-icon-btn {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3;
  pointer-events: auto;
  transition: background 0.15s;
  color: var(--glass-ink);
}

.search-icon-btn:hover { background: rgba(255, 255, 255, 0.15); }
.search-icon-btn.is-active { color: var(--glass-ink-strong); }
.search-icon-btn.is-active:hover { background: var(--glass-btn-hover); }

/* ---- 引擎选择弹窗（由搜索栏变形而来） ---- */
.engine-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(0, 0, 0, 0.28);
  animation: fade-in 0.22s ease both;
}

.engine-picker {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(320px, 88vw);
  height: max-content;
  z-index: 100;
  padding: 6px;
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid var(--glass-border);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.25), 0 8px 20px rgba(0, 0, 0, 0.12);
}

@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.engine-item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  height: 42px;
  padding: 0 14px;
  border-radius: 11px;
  font-size: 14px;
  color: var(--ink);
  transition: background-color 0.15s ease, color 0.15s ease;
}

.engine-item:hover,
.engine-item.is-cursor {
  background: var(--bg-hover);
}

.engine-item.active {
  background: color-mix(in srgb, var(--accent) 14%, transparent);
}

.engine-item.active .engine-item-name {
  color: var(--accent);
  font-weight: 500;
}

.engine-item-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  color: var(--glass-icon);
  transition: color 0.15s ease;
}

.engine-item.active .engine-item-icon {
  color: var(--accent);
}

.engine-item-name {
  flex: 1;
  text-align: left;
}

.engine-item-key {
  font-size: 11px;
  color: var(--ink-ghost);
  background: var(--bg-hover);
  padding: 3px 7px;
  border-radius: 6px;
  letter-spacing: 0.3px;
}

@media (max-width: 640px) {
  .search-wrapper { padding: 0 12px; }
  .search-bar { width: 230px; }
  /* 窄屏下长引擎名会与居中占位重叠，占位文案已含引擎名，图标足以表意 */
  .engine-name { display: none; }
}
</style>
