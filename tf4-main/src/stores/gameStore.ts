// === src/stores/gameStore.ts — Pinia Game Store ===
// 薄封装层：读取 gameState → 提供 Vue 响应式
// 不修改现有 gameState 逻辑，仅做只读桥接

import { defineStore } from 'pinia'
import { ref, computed, shallowRef, triggerRef } from 'vue'

// ---- 类型（复用 js/types.d.ts 中的声明） ----
declare var gameState: any
declare var GSM: any
declare var TIMELINE_PHASES: any[]
declare var FRIEND_THRESHOLDS: any
declare var TRACK_CONFIGS: any

export const useGameStore = defineStore('game', () => {
  // ---- 核心：gameState 的响应式引用 ----
  const ready = ref(false)
  const tick = ref(0)  // 手动触发更新的计数器

  // 每次 GSM 有变化时 tick++
  function _onGSMChange() { tick.value++ }

  // 初始化：等待 gameState 就绪后订阅 GSM
  function init() {
    if (typeof gameState === 'undefined') {
      // gameState 还没初始化，延迟重试
      setTimeout(init, 100)
      return
    }
    ready.value = true
    if (typeof GSM !== 'undefined' && GSM.on) {
      GSM.on('*', _onGSMChange)
      GSM.on('ui:update', _onGSMChange)
    }
    // 兼容旧模式：轮询（如果 GSM 不可用）
    if (typeof GSM === 'undefined') {
      setInterval(() => { tick.value++ }, 2000)
    }
  }

  // ---- Computed: 世界状态 ----
  const globalRisk = computed(() => {
    tick.value // 依赖 tick
    return gameState?.globalRisk ?? 0
  })
  const globalHeat = computed(() => {
    tick.value
    return gameState?.globalHeat ?? 0
  })
  const roundCount = computed(() => {
    tick.value
    return gameState?.roundCount ?? 1
  })
  const date = computed(() => {
    tick.value
    return gameState?.date ? gameState.date.toLocaleDateString('zh-CN') : ''
  })
  const currentPhase = computed(() => {
    tick.value
    const idx = gameState?.currentPhaseIndex ?? 0
    return (TIMELINE_PHASES && TIMELINE_PHASES[idx]) ? TIMELINE_PHASES[idx] : null
  })

  // ---- Computed: 玩家 ----
  const identityType = computed(() => {
    tick.value
    return gameState?.identityType ?? ''
  })
  const masterName = computed(() => {
    tick.value
    return gameState?.masterName ?? ''
  })
  const playerAttributes = computed(() => {
    tick.value
    return gameState?.playerAttributes ?? {}
  })

  // ---- Computed: NPC ----
  const npcs = computed(() => {
    tick.value
    return gameState?.npcs ?? []
  })
  const npcsByGroup = computed(() => {
    const list = npcs.value
    return {
      top: list.filter((n: any) => n.group === '高位').sort((a: any, b: any) => b.popularity - a.popularity),
      mid: list.filter((n: any) => n.group === '中位').sort((a: any, b: any) => b.popularity - a.popularity),
      low: list.filter((n: any) => n.group === '低位').sort((a: any, b: any) => b.popularity - a.popularity),
    }
  })

  // ---- Computed: CP ----
  const cpList = computed(() => {
    tick.value
    const list = gameState?.npcs ?? []
    const seen = new Set<string>()
    const result: any[] = []
    list.forEach((n: any) => {
      if (n.cpWith && (n.cpLove ?? 0) >= 15) {
        const key = [n.name, n.cpWith].sort().join('×')
        if (!seen.has(key)) {
          seen.add(key)
          result.push({ a: n.name, b: n.cpWith, love: n.cpLove, emojiA: n.emoji })
        }
      }
    })
    return result
  })

  // ---- Computed: AI ----
  const isAiMode = computed(() => {
    tick.value
    return gameState?.isAiMode ?? false
  })
  const aiConfigured = computed(() => {
    tick.value
    return gameState?.aiConfigured ?? false
  })

  return {
    ready, tick, init,
    globalRisk, globalHeat, roundCount, date, currentPhase,
    identityType, masterName, playerAttributes,
    npcs, npcsByGroup, cpList,
    isAiMode, aiConfigured
  }
})
