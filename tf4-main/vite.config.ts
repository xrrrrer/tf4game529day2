import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@js': resolve(__dirname, 'js'),
    }
  },
  // 兼容旧 JS 全局变量的关键配置
  build: {
    target: 'es2020',
    rollupOptions: {
      // 不打包外部化已有全局脚本，保持 <script> 标签加载
    }
  },
  server: {
    port: 3000,
    open: true
  }
})
