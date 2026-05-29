<template>
  <!-- GameTopBar: 替换 renderTopBar() + updateQuickStats() -->
  <div class="top-bar" id="top-bar">
    <span class="pill">
      <span :class="modeDotClass" id="mode-dot"></span>
      <strong id="mode-label">{{ modeLabel }}</strong>
    </span>
    <span class="pill" id="quick-stats">
      📅{{ store.date }}|⚠️{{ store.globalRisk }}|🔥{{ store.globalHeat }}|🔄{{ store.roundCount }}轮
    </span>
    <!-- 按钮区保留旧 DOM，由 bindTopBarButtons 管理 -->
    <span style="display:flex;gap:3px;flex-wrap:wrap;" id="top-bar-btns">
      <button class="btn-sm btn-lavender">📬反馈</button>
      <button class="btn-sm btn-rose">👤我的</button>
      <button class="btn-sm btn-mint">📓八卦</button>
      <button class="btn-sm btn-blue">📊排行</button>
      <button class="btn-sm btn-lavender">🎯主攻</button>
      <button v-if="store.identityType === '前线站姐'" class="btn-sm btn-lavender">📸换担</button>
      <button class="btn-sm btn-rose">💬私聊</button>
      <button class="btn-sm btn-lavender">📖回忆</button>
      <button class="btn-sm btn-mint">💾存档</button>
      <button class="btn-sm btn-blue">📂读档</button>
      <button class="btn-sm btn-coral">🔄重置</button>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useGameStore } from '../stores/gameStore'

const store = useGameStore()

const modeLabel = computed(() => {
  if (store.isAiMode && store.aiConfigured) return 'AI模式'
  if (store.isAiMode && !store.aiConfigured) return 'AI(未配置)'
  return '单机模式'
})

const modeDotClass = computed(() => {
  if (store.isAiMode && store.aiConfigured) return 'dot-blue'
  return 'dot-pink'
})

onMounted(() => {
  store.init()
})
</script>
