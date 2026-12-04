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

    <header class="topbar">
      <button
        type="button"
        class="top-btn"
        :title="`当前主题：${settings.theme === 'system' ? '跟随系统' : settings.theme === 'dark' ? '深色' : '浅色'}（点击切换）`"
        @click="settings.cycleTheme"
      >
        <svg v-if="settings.theme === 'dark'" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
        <svg v-else-if="settings.theme === 'light'" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
        <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </svg>
      </button>
    </header>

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

    <footer class="footer">
      <span class="footer-hint hint-key">按任意键开始搜索</span>
      <span class="footer-hint hint-tap">点击搜索框开始搜索</span>
    </footer>

    <button type="button" class="customize-btn" @click="settingsOpen = true">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
      </svg>
      <span>自定义</span>
    </button>

    <SettingsModal :open="settingsOpen" @close="settingsOpen = false" />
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

.topbar {
  position: absolute;
  top: 18px;
  right: 20px;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 8px;
}

.top-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-glass);
  border: 1px solid var(--glass-border);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  color: var(--ink);
  transition: transform 0.2s ease, background-color 0.2s ease;
}

.top-btn:hover {
  transform: scale(1.06);
  background: var(--glass-hover);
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

/* 移动端：快捷入口在上，搜索栏沉到中下部（拇指易达区） */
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

  /* ShortcutGrid 是多根组件（含 Teleport），父作用域样式需 :deep 才能命中 */
  .center-stage :deep(.shortcut-grid) {
    order: 1;
  }

  .search-wrapper {
    order: 2;
    margin-top: auto;
    margin-bottom: 18vh;
    transition: margin-bottom 0.3s var(--ease);
  }

  /* 键盘弹出（输入聚焦）时上移，避免被键盘遮挡；同时快捷方式退场，避免与上移后的搜索栏/建议/引擎列表重叠 */
  .focus-app.is-searching .search-wrapper {
    margin-bottom: 45vh;
  }

  .focus-app.is-searching :deep(.shortcut-grid) {
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s ease;
  }
}

.footer {
  position: absolute;
  bottom: 20px;
  left: 0;
  right: 0;
  /* 右侧留出自定义按钮的占位，避免提示文字被按钮压住 */
  padding: 0 130px;
  text-align: center;
  pointer-events: none;
}

.footer-hint {
  font-size: 12px;
  color: var(--ink-dim);
  letter-spacing: 0.5px;
  text-shadow: 0 0 3px var(--bg), 0 0 8px var(--bg), 0 1px 2px var(--bg);
}

.hint-tap {
  display: none;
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

@media (hover: none) {
  .hint-key {
    display: none;
  }
  .hint-tap {
    display: inline;
  }
}
</style>
