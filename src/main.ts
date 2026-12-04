import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './styles/global.css'

// 本地预览压测：开发环境访问 /?seed100 一次性写入 100 个快捷方式（用完即弃，不影响生产）
if (import.meta.env.DEV && new URLSearchParams(location.search).has('seed100')) {
  localStorage.setItem(
    'focus_shortcut_entries',
    JSON.stringify(
      Array.from({ length: 100 }, (_, i) => ({
        kind: 'link' as const,
        id: `seed-${i}`,
        name: `站点${i + 1}`,
        url: `https://example${i + 1}.com`,
      })),
    ),
  )
  localStorage.setItem('focus_show_shortcuts', 'true')
  history.replaceState(null, '', location.pathname)
}

const app = createApp(App)
app.use(createPinia())
app.mount('#app')
