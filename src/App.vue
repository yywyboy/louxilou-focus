<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { gsap } from 'gsap'
import SearchBox from './components/SearchBox.vue'
import ShortcutGrid from './components/ShortcutGrid.vue'
import SettingsModal from './components/SettingsModal.vue'
import { useSettingsStore } from './stores/settings'

const settings = useSettingsStore()

const searchRef = ref<InstanceType<typeof SearchBox>>()
const searchFocused = ref(false)
const customizeBtnRef = ref<HTMLElement>()
const bgRef = ref<HTMLElement>()
const bgLoaded = ref(false)
const settingsOpen = ref(false)

onMounted(() => {
  const img = new Image()
  img.onload = () => {
    bgLoaded.value = true
  }
  img.src = '/bg.png'
  window.visualViewport?.addEventListener('resize', syncMobileViewport)
  window.visualViewport?.addEventListener('scroll', syncMobileViewport)
  syncMobileViewport()
})

onUnmounted(() => {
  window.visualViewport?.removeEventListener('resize', syncMobileViewport)
  window.visualViewport?.removeEventListener('scroll', syncMobileViewport)
})

/** 移动端：跟随软键盘可视区，把快捷方式区裁到键盘之上，避免被键盘挤压。
 *  锚点用搜索栏底边（不在动画中），任何时刻调用都正确。 */
function syncMobileViewport() {
  if (!window.matchMedia('(max-width: 640px)').matches) return
  const vv = window.visualViewport
  const wrapper = document.querySelector<HTMLElement>('.search-wrapper')
  const grid = document.querySelector<HTMLElement>('.shortcut-grid')
  const stage = document.querySelector<HTMLElement>('.center-stage')
  if (!vv || !wrapper || !grid || !stage) return

  // 空闲时搜索栏沉底的位移量：让栏落在视口约 2/3 处
  const barH = wrapper.offsetHeight || 48
  const idleShift = Math.max(120, Math.round(vv.height * 0.42 - barH / 2))
  stage.style.setProperty('--idle-shift', `${idleShift}px`)

  if (!searchFocused.value && settings.shortcutMode !== 'always') {
    grid.style.maxHeight = ''
    return
  }
  const vvBottom = vv.offsetTop + vv.height
  const gridTop = wrapper.getBoundingClientRect().bottom + 8
  grid.style.maxHeight = `${Math.max(160, vvBottom - gridTop - 8)}px`
}

const bgStyle = computed(() => {
  if (settings.wallpaperMode === 'pure') {
    return { background: 'var(--bg)' }
  }
  if (settings.wallpaperMode === 'gradient') {
    return {
      background:
        'radial-gradient(circle at 20% 20%, rgba(66, 133, 244, 0.28), transparent 45%), radial-gradient(circle at 80% 30%, rgba(234, 67, 53, 0.22), transparent 45%), radial-gradient(circle at 50% 85%, rgba(52, 168, 83, 0.22), transparent 50%), var(--bg)',
    }
  }
  if (settings.wallpaperMode === 'custom' && settings.customWallpaper) {
    return {
      backgroundImage: `url("${settings.customWallpaper}")`,
      backgroundPosition: 'center',
      backgroundSize: 'cover',
      backgroundRepeat: 'no-repeat',
    }
  }
  return {}
})

const isPhotoBg = computed(
  () =>
    settings.wallpaperMode === 'photo' ||
    (settings.wallpaperMode === 'custom' && Boolean(settings.customWallpaper))
)

function onSearchHover() {
  if (bgRef.value && isPhotoBg.value) {
    gsap.to(bgRef.value, { scale: 1.05, duration: 0.6, ease: 'power2.out', overwrite: 'auto' })
  }
}

function onSearchLeave() {
  if (!searchFocused.value && bgRef.value && isPhotoBg.value) {
    gsap.to(bgRef.value, { scale: 1, duration: 0.4, ease: 'power2.out', overwrite: 'auto' })
  }
}

const isMobile = () => window.matchMedia('(max-width: 640px)').matches

function onSearchFocus() {
  searchFocused.value = true
  if (bgRef.value && isPhotoBg.value) {
    // 移动端不做全屏高斯模糊：那是整页卡顿的主因，只保留轻微放大
    if (isMobile()) {
      gsap.to(bgRef.value, { scale: 1.03, duration: 0.6, ease: 'power2.out', overwrite: 'auto' })
    } else {
      gsap.to(bgRef.value, { scale: 1.05, filter: 'blur(8px)', duration: 0.6, ease: 'power2.out', overwrite: 'auto' })
    }
  }
  requestAnimationFrame(syncMobileViewport)
}

function onSearchBlur() {
  searchFocused.value = false
  if (bgRef.value && isPhotoBg.value) {
    if (isMobile()) {
      gsap.to(bgRef.value, { scale: 1, duration: 0.4, ease: 'power2.out', overwrite: 'auto' })
    } else {
      gsap.to(bgRef.value, { scale: 1, filter: 'blur(0px)', duration: 0.4, ease: 'power2.out', overwrite: 'auto' })
    }
  }
  requestAnimationFrame(syncMobileViewport)
}
</script>

<template>
  <div
    class="focus-app"
    :class="{
      'is-searching': searchFocused,
      'shortcut-always': settings.shortcutMode === 'always',
      'shortcut-off': settings.shortcutMode === 'off',
    }"
  >
    <div
      ref="bgRef"
      class="bg"
      :class="{
        'bg--loaded': bgLoaded || !isPhotoBg,
        'bg--photo': settings.wallpaperMode === 'photo',
      }"
      :style="bgStyle"
    />

    <main class="main">
      <div class="center-stage">
        <div class="stage-inner">
          <SearchBox
            ref="searchRef"
            @hover="onSearchHover"
            @leave="onSearchLeave"
            @focus="onSearchFocus"
            @blur="onSearchBlur"
          />

          <ShortcutGrid />
        </div>
      </div>
    </main>

    <button ref="customizeBtnRef" type="button" class="customize-btn" @click="settingsOpen = true">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
      </svg>
      <span>自定义</span>
    </button>

    <SettingsModal :open="settingsOpen" :origin="customizeBtnRef" @close="settingsOpen = false" />
  </div>
</template>

<style scoped>
.focus-app {
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
}

.bg {
  position: absolute;
  inset: 0;
  background-color: var(--bg);
  transform-origin: center;
  will-change: transform, filter;
  opacity: 0;
  transition: opacity 0.6s ease, background 0.4s ease;
}

.bg.bg--photo {
  background: var(--bg) url('/bg.png') center / cover no-repeat;
}

.bg.bg--loaded {
  opacity: 1;
}

.main {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px 64px;
  overflow-y: auto;
}

.center-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 680px;
}

.stage-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
}

/* 快捷方式显示模式：默认「点击弹出」——桌面左栏随搜索聚焦滑入，移动端见下方媒体查询 */
.center-stage :deep(.shortcut-grid) {
  transition: opacity 0.35s ease, transform 0.4s var(--ease), visibility 0s 0.4s;
  opacity: 0;
  visibility: hidden;
  transform: translateY(-50%) translateX(-14px);
}

.focus-app.is-searching :deep(.shortcut-grid),
.focus-app.shortcut-always :deep(.shortcut-grid) {
  opacity: 1;
  visibility: visible;
  transform: translateY(-50%);
  transition: opacity 0.35s ease, transform 0.4s var(--ease), visibility 0s;
}

.focus-app.shortcut-off :deep(.shortcut-grid) {
  display: none;
}

/* 移动端：默认搜索栏沉底；点击后栏固定到顶部，快捷方式填满下方（与条目数无关） */
@media (max-width: 640px) {
  .main {
    align-items: stretch;
    justify-content: flex-start;
    /* 顶距用像素锚定：输入法弹出时不随视口高度跳动 */
    padding: 72px 12px 48px;
  }

  .center-stage {
    height: 100%;
    max-width: none;
    justify-content: flex-start;
    overflow: hidden;
  }

  /* 沉底/吸顶用 transform（可 GPU 补间）；margin-top:auto 无法过渡，是退出时抽搐的来源 */
  .stage-inner {
    display: flex;
    flex-direction: column;
    width: 100%;
    transform: translateY(var(--idle-shift, 38vh));
    transition: transform 0.45s var(--ease);
    will-change: transform;
  }

  .focus-app.is-searching .stage-inner,
  .focus-app.shortcut-always .stage-inner {
    transform: translateY(0);
  }

  .search-wrapper {
    margin: 0 0 16px;
    z-index: 2;
  }

  /* ShortcutGrid 是多根组件（含 Teleport），父作用域样式需 :deep 才能命中。
     只动 opacity/transform，不再补间 height/flex —— 布局属性动画在手机上必卡。 */
  .center-stage :deep(.shortcut-grid) {
    height: 0;
    flex: 0 0 auto;
    margin: 0;
    padding: 0;
    opacity: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
    transform: translateY(16px);
    /* 移动端裁切掉桌面 Dock 的上下渐隐遮罩，避免键盘边缘字被抹掉 */
    -webkit-mask-image: none;
    mask-image: none;
    transition:
      opacity 0.3s ease,
      transform 0.4s var(--ease),
      visibility 0s 0.4s;
  }

  .focus-app.is-searching :deep(.shortcut-grid),
  .focus-app.shortcut-always :deep(.shortcut-grid) {
    height: auto;
    flex: 1 1 auto;
    min-height: 0;
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
    overflow-y: auto;
    overflow-x: hidden;
    transform: none;
    transition:
      opacity 0.3s ease,
      transform 0.4s var(--ease),
      visibility 0s;
  }

  /* 输入文字时建议列表接管栏下方空间，快捷方式先退场 */
  .search-wrapper:has(.search-input:not(:placeholder-shown)) + :deep(.shortcut-grid) {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
  }

  /* 移动端玻璃模糊减配：全屏 backdrop 上的大 blur 是卡顿放大器 */
  :deep(.search-bar) {
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }
}

.customize-btn {
  position: absolute;
  right: 20px;
  bottom: 18px;
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: var(--ink);
  background: var(--bg-glass);
  border: 1px solid var(--glass-border);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
  transition: transform 0.2s ease, background-color 0.2s ease;
}

.customize-btn:hover {
  transform: translateY(-1px);
  background: var(--glass-hover);
}
</style>
