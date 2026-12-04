<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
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
})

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
    gsap.to(bgRef.value, { scale: 1.05, duration: 0.6, ease: 'power2.out' })
  }
}

function onSearchLeave() {
  if (!searchFocused.value && bgRef.value && isPhotoBg.value) {
    gsap.to(bgRef.value, { scale: 1, filter: 'blur(0px)', duration: 0.4, ease: 'power2.out' })
  }
}

function onSearchFocus() {
  searchFocused.value = true
  if (bgRef.value && isPhotoBg.value) {
    gsap.to(bgRef.value, { scale: 1.05, filter: 'blur(8px)', duration: 0.6, ease: 'power2.out' })
  }
}

function onSearchBlur() {
  searchFocused.value = false
  if (bgRef.value && isPhotoBg.value) {
    gsap.to(bgRef.value, { scale: 1, filter: 'blur(0px)', duration: 0.4, ease: 'power2.out' })
  }
}
</script>

<template>
  <div class="focus-app" :class="{ 'is-searching': searchFocused }">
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
        <SearchBox
          ref="searchRef"
          @hover="onSearchHover"
          @leave="onSearchLeave"
          @focus="onSearchFocus"
          @blur="onSearchBlur"
        />

        <ShortcutGrid />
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

/* 快捷方式容器统一过渡 */
.center-stage :deep(.shortcut-grid) {
  transition: opacity 0.35s ease, transform 0.4s var(--ease), visibility 0s 0.4s;
}

/* 移动端：点击搜索栏后整组上移，快捷方式在搜索栏下方淡入 */
@media (max-width: 640px) {
  .main {
    align-items: stretch;
    justify-content: flex-start;
    padding: 10vh 12px 64px;
  }

  .center-stage {
    height: 100%;
    max-width: none;
    justify-content: flex-start;
  }

  /* 搜索栏在上、整组贴底；快捷方式默认收起不占位 */
  .search-wrapper {
    margin-top: auto;
    margin-bottom: 18vh;
    transition: margin-bottom 0.45s var(--ease);
  }

  /* ShortcutGrid 是多根组件（含 Teleport），父作用域样式需 :deep 才能命中 */
  .center-stage :deep(.shortcut-grid) {
    max-height: 0;
    margin: 0 auto;
    padding: 0;
    opacity: 0;
    overflow: hidden;
    visibility: hidden;
    transform: translateY(16px);
    transition:
      max-height 0.45s var(--ease),
      margin 0.45s var(--ease),
      opacity 0.35s ease,
      transform 0.45s var(--ease),
      visibility 0s 0.45s;
  }

  /* 点击搜索栏：整组上移，快捷方式在栏下方上移淡入 */
  .focus-app.is-searching .search-wrapper {
    margin-bottom: 8px;
  }

  .focus-app.is-searching :deep(.shortcut-grid) {
    max-height: 55vh;
    margin: 0 auto 18vh;
    overflow-y: auto;
    opacity: 1;
    visibility: visible;
    transform: none;
    transition:
      max-height 0.45s var(--ease),
      margin 0.45s var(--ease),
      opacity 0.35s ease,
      transform 0.45s var(--ease),
      visibility 0s;
  }

  /* 输入文字时建议列表接管栏下方空间，快捷方式先退场 */
  .search-wrapper:has(.search-input:not(:placeholder-shown)) + :deep(.shortcut-grid) {
    opacity: 0;
    visibility: hidden;
  }

  /* 触屏键盘弹出：压缩快捷方式可视区并抬高整组，保证栏与列表都在键盘之上 */
  @media (hover: none) {
    .focus-app.is-searching :deep(.shortcut-grid) {
      max-height: 34vh;
      margin-bottom: 40vh;
    }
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
