<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { gsap } from 'gsap'
import SearchBox from './components/SearchBox.vue'

const searchRef = ref<InstanceType<typeof SearchBox>>()
const searchFocused = ref(false)
const bgRef = ref<HTMLElement>()
const bgLoaded = ref(false)

onMounted(() => {
  // 预加载背景图
  const img = new Image()
  img.onload = () => {
    bgLoaded.value = true
  }
  img.src = '/bg.jpg'
})

function onSearchHover() {
  if (bgRef.value) {
    gsap.to(bgRef.value, { scale: 1.05, duration: 0.6, ease: 'power2.out' })
  }
}

function onSearchLeave() {
  if (!searchFocused.value && bgRef.value) {
    gsap.to(bgRef.value, { scale: 1, filter: 'blur(0px)', duration: 0.4, ease: 'power2.out' })
  }
}

function onSearchFocus() {
  searchFocused.value = true
  if (bgRef.value) {
    gsap.to(bgRef.value, { scale: 1.05, filter: 'blur(8px)', duration: 0.6, ease: 'power2.out' })
  }
}

function onSearchBlur() {
  searchFocused.value = false
  if (bgRef.value) {
    gsap.to(bgRef.value, { scale: 1, filter: 'blur(0px)', duration: 0.4, ease: 'power2.out' })
  }
}
</script>

<template>
  <div class="focus-app">
    <div ref="bgRef" class="bg" :class="{ 'bg--loaded': bgLoaded }"></div>
    <div class="main">
      <SearchBox
        ref="searchRef"
        @hover="onSearchHover"
        @leave="onSearchLeave"
        @focus="onSearchFocus"
        @blur="onSearchBlur"
      />
    </div>
    <footer class="footer">
      <span class="footer-hint hint-key">按任意键开始搜索</span>
      <span class="footer-hint hint-tap">点击搜索框开始搜索</span>
    </footer>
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
  background: var(--bg) url('/bg.jpg') center / cover no-repeat;
  transform-origin: center;
  will-change: transform, filter;
  opacity: 0;
  transition: opacity 0.6s ease;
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
}

.footer {
  position: absolute;
  bottom: 24px;
  left: 0;
  right: 0;
  text-align: center;
  pointer-events: none;
}

.footer-hint {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.75);
  letter-spacing: 0.5px;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
}

.hint-tap { display: none; }

@media (hover: none) {
  .hint-key { display: none; }
  .hint-tap { display: inline; }
}

@media (prefers-color-scheme: dark) {
  .footer-hint {
    color: rgba(255, 255, 255, 0.65);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.7);
  }
}

@media (max-width: 640px) {
  .footer {
    bottom: 16px;
  }
}
</style>
