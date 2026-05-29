// === js/gsm-adapter.js — GSM 兼容适配层 ===
// 提供渐进式迁移工具：安全的 npc.friend += 5 替代方案
// 零破坏：所有旧代码继续工作，新代码使用 GSM API

(function(){
    'use strict';

    // ============ 迁移辅助函数 ============

    /**
     * 安全修改 NPC 属性（替代直接的 npc.friend += 5）
     * @param {number|object} npcOrId - NPC 对象或 ID
     * @param {string} prop - 属性名
     * @param {number} delta - 变化量（正数增加，负数减少）
     * @param {string} source - 来源标识
     * @returns {number} 新值
     */
    window.npcDelta = function(npcOrId, prop, delta, source){
        var npc = typeof npcOrId === 'object' ? npcOrId : gameState.npcs.find(function(n){ return n.id === npcOrId; });
        if(!npc) return NaN;
        var oldVal = npc[prop] || 0;
        var newVal = clamp(oldVal + delta, 0, 100);
        npc[prop] = newVal;
        GSM.setNpcProp(npc.id, prop, newVal, oldVal, source || 'npcDelta');
        return newVal;
    };

    /**
     * 安全设置 NPC 属性（替代直接的 npc.status = '内耗'）
     */
    window.npcSet = function(npcOrId, prop, value, source){
        var npc = typeof npcOrId === 'object' ? npcOrId : gameState.npcs.find(function(n){ return n.id === npcOrId; });
        if(!npc) return;
        var oldVal = npc[prop];
        npc[prop] = value;
        GSM.setNpcProp(npc.id, prop, value, oldVal, source || 'npcSet');
    };

    /**
     * 安全修改世界属性
     */
    window.worldDelta = function(prop, delta, source){
        var oldVal = gameState[prop] || 0;
        var newVal = clamp(oldVal + delta, 0, 100);
        gameState[prop] = newVal;
        GSM.setWorldProp(prop, newVal, oldVal, source || 'worldDelta');
        return newVal;
    };

    /**
     * 安全修改玩家属性
     */
    window.playerDelta = function(attr, delta, source){
        var oldVal = gameState.playerAttributes[attr] || 0;
        var newVal = clamp(oldVal + delta, 0, 100);
        gameState.playerAttributes[attr] = newVal;
        GSM.setPlayerAttr(attr, newVal, oldVal, source || 'playerDelta');
        return newVal;
    };

    // ============ GSM 初始化 ============

    /** 在 rebridgeGameState 之后调用，安装全局 Proxy 拦截 */
    window.initGSM = function(){
        GSM.mute();

        // 安装全局 setter 拦截（world.* / player.*）
        GSM.installGlobalProxy();

        // 如果已有 NPC 数据，启用追踪
        if(gameState.npcs && gameState.npcs.length > 0){
            GSM.enableNpcTracking();
        }

        GSM.unmute();

        // ============ 注册智能脏标记钩子（v2 增量更新） ============
        // 每种状态变更只标记相关的渲染器，避免全量刷新

        GSM.on('npc:friend:changed', function(data){
            if (data && data.npcId !== undefined) {
                UIDispatcher.markDirty('npcGrid', data.npcId);
            }
        });
        GSM.on('npc:vinegar:changed', function(data){
            if (data && data.npcId !== undefined) {
                UIDispatcher.markDirty('npcGrid', data.npcId);
            }
        });
        GSM.on('npc:love:changed', function(data){
            if (data && data.npcId !== undefined) {
                UIDispatcher.markDirty('npcGrid', data.npcId);
            }
            UIDispatcher.markDirty('cpBox');
        });
        GSM.on('npc:status:changed', function(data){
            if (data && data.npcId !== undefined) {
                UIDispatcher.markDirty('npcGrid', data.npcId);
            }
        });
        GSM.on('npc:popularity:changed', function(data){
            if (data && data.npcId !== undefined) {
                UIDispatcher.markDirty('npcGrid', data.npcId);
            }
        });
        GSM.on('npc:trust:changed', function(data){
            if (data && data.npcId !== undefined) {
                UIDispatcher.markDirty('npcGrid', data.npcId);
            }
        });
        GSM.on('npc:stress:changed', function(data){
            if (data && data.npcId !== undefined) {
                UIDispatcher.markDirty('npcGrid', data.npcId);
            }
        });
        GSM.on('npc:confidence:changed', function(data){
            if (data && data.npcId !== undefined) {
                UIDispatcher.markDirty('npcGrid', data.npcId);
            }
        });

        // 世界属性变更 → 顶栏 + 快速状态
        GSM.on('world:risk:changed', function(){
            UIDispatcher.markDirty('topBar');
            UIDispatcher.markDirty('quickStats');
        });
        GSM.on('world:heat:changed', function(){
            UIDispatcher.markDirty('topBar');
            UIDispatcher.markDirty('quickStats');
        });
        GSM.on('world:phase:changed', function(){
            UIDispatcher.markDirty('timeline');
            UIDispatcher.markDirty('topBar');
            UIDispatcher.markDirty('quickStats');
        });
        GSM.on('world:round:changed', function(){
            UIDispatcher.markDirty('quickStats');
        });

        // 玩家属性变更 → 主控状态
        GSM.on('player:attr:changed', function(){
            UIDispatcher.markDirty('masterStatus');
        });

        // 通配符：所有 GSM mutation 最终触发分阶段 UI 冲刷
        GSM.on('*', function(event, data){
            if (event === 'ui:update') return; // 避免循环
            // 使用 UpdatePipeline 分阶段冲刷（避免同步全量刷新）
            if (typeof UpdatePipeline !== 'undefined') {
                UpdatePipeline.scheduleFlush('normal');
            } else if (typeof updateUI === 'function') {
                // 回退：旧版同步刷新
                try { updateUI(); } catch(e) {}
            }
        });

        console.log('[GSM] 状态管理器已初始化 (v2.0, 增量UI更新)');
    };

    /**
     * NPC 初始化/重新加载后调用，确保新 NPC 也被 Proxy 追踪
     */
    window.refreshGSM = function(){
        GSM.enableNpcTracking();
        GSM.installGlobalProxy();
    };

    // ============ 迁移速查表（注释用） ============
    /*
     * 旧写法                          → 新写法
     * ─────────────────────────────────────────────────
     * npc.friend += 5                 → npcDelta(npc, 'friend', 5)
     * npc.friend = 55                 → npcSet(npc, 'friend', 55)
     * npc.love += 3                   → npcDelta(npc, 'love', 3)
     * npc.vinegar += 4                → npcDelta(npc, 'vinegar', 4)
     * npc.status = '内耗'              → npcSet(npc, 'status', '内耗')
     * npc.popularity = clamp(...)     → npcSet(npc, 'popularity', clamp(...))
     * gameState.globalRisk += 3       → worldDelta('globalRisk', 3)
     * gameState.globalHeat += 5       → worldDelta('globalHeat', 5)
     * gameState.roundCount++          → GSM.advanceRound(gameState.roundCount+1)
     * playerAttributes['X'] += 2     → playerDelta('X', 2)
     *
     * 事务模式（多步原子操作）：
     *   GSM.beginTransaction('结算');
     *   npcDelta(npc1, 'friend', 2);
     *   npcDelta(npc2, 'vinegar', 4);
     *   worldDelta('globalRisk', 3);
     *   GSM.commitTransaction();  // 一次性触发 UI 更新
     */

})();
