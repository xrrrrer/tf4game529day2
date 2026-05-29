// === src/main.ts — Vue3 入口 ===
// 渐进式迁移：Vue 挂载到特定容器，与旧 JS 并存
// 旧 script 标签在 Vue 之后加载，gameState 等全局变量可用

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
app.mount('#vue-app')
