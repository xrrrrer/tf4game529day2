// === js/npc-memory.js — NPC长期记忆系统 v1.0 ===
// Phase 6: 记忆存储 + 情感权重 + 记忆衰减 + imprint联动
// 加载顺序: 在 ai-state-machine.js 之后、game-engine.js 之前

var NPCMemory = (function(){
    'use strict';

    // ============ 配置 ============
    var MAX_MEMORIES = 20;          // 每个NPC最多保留的记忆
    var CONSOLIDATION_ROUNDS = 5;   // 多少回合后记忆固化为人格印记
    var HIGH_IMPACT_THRESHOLD = 5;  // |impact|>=5 视为高影响事件

    // 情感标签 → impact映射
    var EMOTION_IMPACT = {
        'positive':  3,     // 正面互动
        'negative': -4,     // 负面冲突
        'traumatic':-7,     // 创伤事件
        'warm':      2,     // 温暖互动
        'betrayal': -6,     // 背叛
        'support':   4,     // 支持
        'competition':-3,   // 竞争
        'neglect':  -2      // 被忽视
    };

    // ============ 核心 ============

    /**
     * 为NPC添加一条记忆
     * @param {number} npcId
     * @param {string} type - 记忆类型标签
     * @param {string} summary - 简述
     * @param {number} impact - 情感影响（正=好，负=坏）
     * @param {Array} tags - 额外标签
     */
    function addMemory(npc, type, summary, impact, tags){
        if(!npc) return null;
        if(!npc.memories) npc.memories = [];
        impact = impact || 0;
        tags = tags || [];
        var round = 0, date = '';
        try {
            if(typeof gameState !== 'undefined'){
                round = gameState.roundCount || 0;
                if(gameState.date) date = gameState.date.toLocaleDateString('zh-CN');
            }
        } catch(e){}

        var mem = {
            id: (npc.memories.length > 0 ? npc.memories[npc.memories.length-1].id + 1 : 1),
            type: type,
            summary: summary,
            impact: impact,
            tags: tags,
            round: round,
            date: date,
            consolidated: false,
            consolidationRound: 0
        };

        npc.memories.push(mem);
        // 超过上限时移除最旧的非高影响记忆
        if(npc.memories.length > MAX_MEMORIES){
            _pruneMemories(npc);
        }
        return mem;
    }

    /** 裁剪旧记忆（优先保留高影响/未固化的） */
    function _pruneMemories(npc){
        // 排序：未固化的优先，高影响的优先
        npc.memories.sort(function(a, b){
            if(a.consolidated !== b.consolidated) return a.consolidated ? 1 : -1;
            return Math.abs(b.impact) - Math.abs(a.impact);
        });
        // 移除最末尾的
        npc.memories = npc.memories.slice(0, MAX_MEMORIES);
    }

    /**
     * 记忆固化：将旧记忆转化为人格印记
     * 每回合调用，处理round差距>=CONSOLIDATION_ROUNDS的未固化记忆
     */
    function consolidateMemories(npc){
        if(!npc || !npc.memories) return [];
        var currentRound = 0;
        try { if(typeof gameState !== 'undefined') currentRound = gameState.roundCount || 0; } catch(e){}
        var consolidated = [];
        for(var i = 0; i < npc.memories.length; i++){
            var mem = npc.memories[i];
            if(mem.consolidated) continue;
            if(currentRound - mem.round >= CONSOLIDATION_ROUNDS){
                mem.consolidated = true;
                mem.consolidationRound = currentRound;
                consolidated.push(mem);
                // 高影响负面记忆 → 人格印记增长
                if(mem.impact < -HIGH_IMPACT_THRESHOLD && typeof StatSystem !== 'undefined'){
                    _applyMemoryImprint(npc, mem);
                }
            }
        }
        return consolidated;
    }

    /** 记忆 → imprint 转化 */
    function _applyMemoryImprint(npc, mem){
        var imprintAmount = Math.abs(mem.impact) * 0.5;
        // 根据记忆类型决定影响的人格特质
        var tags = mem.tags || [];
        if(tags.indexOf('betrayal') !== -1 || tags.indexOf('negative') !== -1){
            StatSystem.addImprint(npc, 'paranoid', imprintAmount * 0.5);
        }
        if(tags.indexOf('competition') !== -1 || tags.indexOf('neglect') !== -1){
            StatSystem.addImprint(npc, 'inferiority', imprintAmount * 0.4);
        }
        if(tags.indexOf('traumatic') !== -1){
            StatSystem.addImprint(npc, 'paranoid', imprintAmount * 0.7);
            StatSystem.addImprint(npc, 'inferiority', imprintAmount * 0.3);
        }
    }

    /**
     * 从executeSettlement的变更中自动生成记忆
     * @param {object} npc
     * @param {object} changes - roundChanges 数组
     * @param {string} eventType - E01-E08（可选）
     */
    function autoRecordFromChanges(npc, changes, eventType){
        if(!npc || !changes || changes.length === 0) return;
        var impact = 0;
        var tags = [];
        // 计算综合impact
        for(var i = 0; i < changes.length; i++){
            var c = changes[i];
            if(c.type === 'npc'){
                if(c.detail.indexOf('好感') !== -1){
                    var delta = _extractDelta(c.detail);
                    impact += delta * 0.5;
                    tags.push(delta > 0 ? 'positive' : 'negative');
                }
            }
        }
        // 加入eventType标签
        if(eventType){
            var typeMap = { E01:'positive', E02:'positive', E05:'positive', E06:'competition', E07:'warm', E08:'negative' };
            tags.push(typeMap[eventType] || 'neutral');
        }
        if(Math.abs(impact) >= 1){
            var summary = '第' + _safeRound() + '轮' + (eventType ? '['+eventType+']' : '') + '互动';
            addMemory(npc, eventType || 'interaction', summary, impact, tags);
        }
    }

    function _extractDelta(detail){
        var m = detail.match(/\(([+-]?\d+)\)/);
        return m ? parseInt(m[1]) : 0;
    }
    function _safeRound(){
        try { if(typeof gameState !== 'undefined') return gameState.roundCount || 0; } catch(e){}
        return 0;
    }

    /**
     * 获取NPC的记忆摘要（供AI prompt使用）
     */
    function getMemoryContext(npc, maxItems){
        maxItems = maxItems || 5;
        if(!npc || !npc.memories || npc.memories.length === 0) return '';
        // 取最近的未固化记忆
        var recent = npc.memories.filter(function(m){ return !m.consolidated; }).slice(-maxItems);
        if(recent.length === 0){
            recent = npc.memories.slice(-maxItems);
        }
        var lines = [];
        for(var i = 0; i < recent.length; i++){
            var m = recent[i];
            var sign = m.impact > 0 ? '+' : '';
            lines.push('[' + m.round + ']' + m.summary + '(' + sign + m.impact.toFixed(1) + ')');
        }
        return lines.join('; ');
    }

    /**
     * 计算NPC的情感倾向（基于累积记忆）
     * @returns {number} -1~1，正=正面倾向
     */
    function getEmotionalBias(npc){
        if(!npc || !npc.memories || npc.memories.length === 0) return 0;
        var total = 0;
        for(var i = 0; i < npc.memories.length; i++){
            var mem = npc.memories[i];
            var weight = mem.consolidated ? 0.3 : 1.0; // 固化记忆权重降低
            total += mem.impact * weight;
        }
        return Math.max(-1, Math.min(1, total / (npc.memories.length * 5)));
    }

    // ============ 批量处理 ============

    /** 对所有NPC执行记忆固化 */
    function consolidateAll(){
        if(!gameState || !gameState.npcs) return [];
        var allConsolidated = [];
        gameState.npcs.forEach(function(npc){
            var c = consolidateMemories(npc);
            if(c.length > 0){
                allConsolidated.push({ npcId:npc.id, npcName:npc.name, consolidated:c.length });
            }
        });
        return allConsolidated;
    }

    /** 重置所有NPC记忆 */
    function resetAll(){
        if(!gameState || !gameState.npcs) return;
        gameState.npcs.forEach(function(npc){ npc.memories = []; });
    }

    return {
        MAX_MEMORIES: MAX_MEMORIES,
        EMOTION_IMPACT: EMOTION_IMPACT,
        addMemory: addMemory,
        autoRecordFromChanges: autoRecordFromChanges,
        consolidateMemories: consolidateMemories,
        consolidateAll: consolidateAll,
        getMemoryContext: getMemoryContext,
        getEmotionalBias: getEmotionalBias,
        resetAll: resetAll
    };
})();
