<template>
  <!-- Vue3 根组件：渐进式替换旧 DOM -->
  <!-- 只渲染已有 DOM 容器的 Vue 增强版本 -->
  <ToastContainer />
  <GameTopBar />
</template>

<script setup lang="ts">
import ToastContainer from './components/ToastContainer.vue'
import GameTopBar from './components/GameTopBar.vue'
</script>
