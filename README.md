# Louxilou Focus

一个简洁的搜索引擎聚合起始页：多引擎切换、实时搜索建议、玻璃态 UI。

## 功能

- 多引擎搜索：Google、Bing、百度、GitHub、B站、抖音，支持快速切换
- 搜索建议：Google / Bing / 百度 / B站 实时联想（经代理转发，绕过浏览器跨域限制）
- 玻璃态（Glassmorphism）界面，背景图聚焦虚化动效
- 自动暗色模式（跟随系统）
- 记住上次使用的搜索引擎（localStorage）
- 全键盘操作支持

## 快捷键

| 快捷键 | 功能 |
|--------|------|
| 任意字符 | 聚焦搜索框 |
| `Enter` | 执行搜索 |
| `↑` / `↓` | 选择搜索建议 |
| `Escape` | 关闭引擎列表 / 退出搜索 |
| `Alt` + `1`~`6` | 快速切换搜索引擎 |

## 项目结构

```
louxilou-focus/
├── public/
│   └── bg.jpg                     # 页面背景图
├── src/
│   ├── main.ts                    # 应用入口
│   ├── App.vue                    # 根组件，背景聚焦动效
│   ├── vite-env.d.ts              # 环境变量类型声明
│   ├── components/
│   │   ├── SearchBox.vue          # 搜索框、引擎切换、键盘交互
│   │   └── SearchSuggestions.vue  # 搜索建议列表
│   ├── composables/
│   │   └── useSuggestions.ts      # 建议拉取、缓存、多格式解析
│   ├── stores/
│   │   └── engines.ts             # 搜索引擎状态管理（Pinia）
│   └── styles/
│       └── global.css             # 全局样式、暗色模式
├── worker/
│   └── index.js                   # Cloudflare Worker：搜索建议代理
├── .github/workflows/
│   └── deploy.yml                 # 推送 master 自动部署 Cloudflare Pages
├── vite.config.ts                 # Vite 配置，内置本地建议代理
├── wrangler.worker.toml           # Worker 部署配置
└── .env.example                   # 环境变量示例
```

## 技术栈

- [Vue 3](https://vuejs.org/) + Composition API
- [TypeScript](https://www.typescriptlang.org/)
- [Vite](https://vitejs.dev/)
- [Pinia](https://pinia.vuejs.org/)
- [GSAP](https://greensock.com/gsap/)
- [Cloudflare Pages](https://pages.cloudflare.com/) / [Workers](https://workers.cloudflare.com/)

## 开发

```bash
npm install        # 安装依赖
npm run dev        # 启动开发服务器
npm run build      # 类型检查并构建生产版本
npm run preview    # 本地预览构建产物
npm run lint       # 代码检查
npm run lint:fix   # 自动修复可修复问题
npm run format     # Prettier 格式化
```

## 搜索建议代理

浏览器直连各引擎的建议 API 会受跨域限制，因此建议请求统一经代理转发。支持建议的引擎：Google、Bing、百度、B站（GitHub、抖音无公开建议接口）。

接口格式：`GET <代理地址>?engine=<引擎 id>&q=<关键词>`

项目中有两条代理链路：

1. **生产环境**：Cloudflare Worker（`worker/index.js`，服务名 `focus-suggest`，路由 `/suggest`）。前端默认请求该 Worker，地址见 `src/composables/useSuggestions.ts` 的 `PROXY_URL`，可用环境变量覆盖。
2. **本地开发**：Vite 中间件（`vite.config.ts` 中的 `suggest-proxy` 插件，路由 `/api/suggest`）。默认不启用——前端仍会请求线上 Worker；若要走本地代理，在 `.env` 中把 `VITE_SUGGEST_PROXY` 设为 `/api/suggest`。

代理统一处理 GBK/GB2312 转码、JSONP 包裹剥离和 CORS 放行。

### 环境变量

复制 `.env.example` 为 `.env`（已被 git 忽略）：

| 变量 | 说明 |
|------|------|
| `VITE_SUGGEST_PROXY` | 建议代理地址。留空则使用内置默认 Worker 地址；本地开发可设为 `/api/suggest` |

## 部署

### 网页（Cloudflare Pages）

推送 `master` 分支后，GitHub Actions 自动构建并部署（`.github/workflows/deploy.yml`）。仓库需配置以下 Secrets：

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

### 建议代理（Cloudflare Worker）

```bash
npx wrangler -c wrangler.worker.toml deploy
```

部署后如需改用新地址，更新 `VITE_SUGGEST_PROXY` 或 `src/composables/useSuggestions.ts` 中的默认地址。

## License

MIT
