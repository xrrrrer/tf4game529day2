<template>
  <!-- ToastContainer: 替换旧 toast DOM 操作 -->
  <Teleport to="#toast-container">
    <TransitionGroup name="toast" tag="div">
      <div
        v-for="t in toasts"
        :key="t.id"
        class="toast"
      >💫{{ t.message }}</div>
    </TransitionGroup>
  </Teleport>
</template>

<script setup lang="ts">
import { ref } from 'vue'

interface Toast {
  id: number
  message: string
}

const toasts = ref<Toast[]>([])
let _id = 0

// 全局暴露：兼容旧 showToast() 调用
;(window as any).__vueToast = (msg: string, duration = 2200) => {
  const id = ++_id
  toasts.value.push({ id, message: msg })
  setTimeout(() => {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }, duration)
}

// 拦截旧的 showToast（如果存在）
setTimeout(() => {
  if (typeof (window as any).showToast === 'function') {
    const orig = (window as any).showToast
    ;(window as any).showToast = (msg: string, d?: number) => {
      (window as any).__vueToast(msg, d)
    }
  }
}, 500)
</script>

<style scoped>
.toast-enter-active { transition: all 0.3s ease; }
.toast-leave-active { transition: all 0.2s ease; }
.toast-enter-from { opacity: 0; transform: translateY(10px); }
.toast-leave-to { opacity: 0; transform: translateY(-10px); }
</style>
