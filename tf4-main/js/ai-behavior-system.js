// === js/ai-behavior-system.js — AI行为系统 v1.0 ===
// Phase 3: NPC自主行为框架（骨架阶段，默认无注册行为）
// 加载顺序: 在 ai-state-machine.js 之后、game-engine.js 之前

var AIBehaviorSystem = (function(){
    'use strict';

    // ============ 行为注册表 ============
    /** @type {Array<{id:string,label:string,priority:number,cooldown:number,condition:Function,execute:Function}>} */
    var BEHAVIORS = [];

    // ============ 内部状态 ============
    /** 每NPC每回合最多执行一次行为 */
    var _lastBehaviorRound = {}; // npcId → roundNumber
    /** 行为冷却追踪 */
    var _behaviorCooldowns = {}; // npcId → { behaviorId: remainingRounds }

    // ============ 工具函数 ============
    function _gameRound(){
        try { if(typeof gameState !== 'undefined') return gameState.roundCount || 0; } catch(e){}
        return 0;
    }

    function _findNpc(npcId){
        if(!gameState || !gameState.npcs) return null;
        for(var i = 0; i < gameState.npcs.length; i++){
            if(Number(gameState.npcs[i].id) === Number(npcId)) return gameState.npcs[i];
        }
        return null;
    }

    // ============ 行为注册 ============

    /**
     * 注册一个新行为
     * @param {{ id:string, label:string, priority?:number, cooldown?:number,
     *          condition:(npc)=>boolean, execute:(npc)=>void }} def
     */
    function registerBehavior(def){
        if(!def || !def.id || typeof def.condition !== 'function' || typeof def.execute !== 'function'){
            console.warn('[AIBehaviorSystem] 注册失败：缺少 id/condition/execute', def);
            return false;
        }
        // 去重
        for(var i = 0; i < BEHAVIORS.length; i++){
            if(BEHAVIORS[i].id === def.id){
                console.warn('[AIBehaviorSystem] 行为已存在，覆盖:', def.id);
                BEHAVIORS[i] = def;
                return true;
            }
        }
        BEHAVIORS.push(def);
        // 按priority降序排列（高优先级在前）
        BEHAVIORS.sort(function(a, b){ return (b.priority || 0) - (a.priority || 0); });
        return true;
    }

    /** 获取所有已注册行为（只读） */
    function getBehaviors(){
        return BEHAVIORS.slice();
    }

    // ============ 条件检查 ============

    /**
     * 检查NPC是否可以执行指定行为
     * @returns {{ can:boolean, reason:string }}
     */
    function canExecuteBehavior(npc, behaviorDef){
        if(!npc || !npc.stats) return { can: false, reason: 'NPC无效' };
        if(!behaviorDef) return { can: false, reason: '行为定义无效' };

        var npcId = npc.id;
        var currentRound = _gameRound();

        // 规则1: 每NPC每回合最多一次行为
        if(_lastBehaviorRound[npcId] && _lastBehaviorRound[npcId] >= currentRound){
            return { can: false, reason: '本回合已执行过行为' };
        }

        // 规则2: 冷却检查
        if(_behaviorCooldowns[npcId] && _behaviorCooldowns[npcId][behaviorDef.id]){
            var remaining = _behaviorCooldowns[npcId][behaviorDef.id];
            if(remaining > 0){
                return { can: false, reason: '冷却中(' + remaining + '回合)' };
            }
        }

        // 规则3: 自定义条件
        try {
            if(!behaviorDef.condition(npc)){
                return { can: false, reason: '不满足行为条件' };
            }
        } catch(e){
            return { can: false, reason: '条件检查异常: ' + e.message };
        }

        return { can: true, reason: '' };
    }

    // ============ 行为执行 ============

    /**
     * 执行指定行为（含EventBus emit + DebugMonitor记录）
     * @returns {{ ok:boolean, reason:string }}
     */
    function executeBehavior(npc, behaviorDef){
        if(!npc || !behaviorDef) return { ok: false, reason: '参数无效' };

        var checkResult = canExecuteBehavior(npc, behaviorDef);
        if(!checkResult.can){
            return { ok: false, reason: checkResult.reason };
        }

        var npcId = npc.id;
        var currentRound = _gameRound();

        // 标记已执行
        _lastBehaviorRound[npcId] = currentRound;

        // 设置冷却
        if(behaviorDef.cooldown && behaviorDef.cooldown > 0){
            if(!_behaviorCooldowns[npcId]) _behaviorCooldowns[npcId] = {};
            _behaviorCooldowns[npcId][behaviorDef.id] = behaviorDef.cooldown;
        }

        // 执行行为
        try {
            behaviorDef.execute(npc);
        } catch(e){
            console.warn('[AIBehaviorSystem] 行为执行异常:', behaviorDef.id, e);
            return { ok: false, reason: '执行异常: ' + e.message };
        }

        // EventBus emit
        if(typeof EventBus !== 'undefined'){
            try {
                EventBus.emit('npc:behavior', {
                    npcId: npcId,
                    npcName: npc.name || '?',
                    behaviorId: behaviorDef.id,
                    behaviorLabel: behaviorDef.label || behaviorDef.id,
                    priority: behaviorDef.priority || 0,
                    round: currentRound
                });
            } catch(e){ /* 静默 */ }
        }

        // DebugMonitor记录
        if(window.DebugMonitor && DebugMonitor.logBehavior){
            DebugMonitor.logBehavior({
                npcId: npcId,
                npcName: npc.name || '?',
                behaviorId: behaviorDef.id,
                behaviorLabel: behaviorDef.label || behaviorDef.id,
                round: currentRound
            });
        }

        return { ok: true, reason: '' };
    }

    // ============ 每回合 tick ============

    /**
     * 每回合执行：遍历所有NPC × 所有行为（按priority排序）
     * @returns {Array} 执行结果列表
     */
    function tick(){
        if(!gameState || !gameState.npcs) return [];
        if(BEHAVIORS.length === 0) return []; // 无注册行为，快速退出

        var results = [];
        var currentRound = _gameRound();

        // 遍历NPC
        for(var i = 0; i < gameState.npcs.length; i++){
            var npc = gameState.npcs[i];
            if(!npc || !npc.stats) continue;
            // 该NPC本回合是否已执行过行为
            if(_lastBehaviorRound[npc.id] && _lastBehaviorRound[npc.id] >= currentRound) continue;

            // 遍历行为（已按priority排序）
            for(var j = 0; j < BEHAVIORS.length; j++){
                var bDef = BEHAVIORS[j];
                var result = executeBehavior(npc, bDef);
                if(result.ok){
                    results.push({
                        npcId: npc.id,
                        npcName: npc.name,
                        behaviorId: bDef.id,
                        behaviorLabel: bDef.label || bDef.id
                    });
                    break; // 每NPC每回合最多一个行为
                }
            }
        }
        return results;
    }

    // ============ 冷却推进 ============

    /** 每回合推进冷却 */
    function tickCooldowns(){
        var npcIds = Object.keys(_behaviorCooldowns);
        for(var i = 0; i < npcIds.length; i++){
            var id = npcIds[i];
            var cd = _behaviorCooldowns[id];
            var keys = Object.keys(cd);
            for(var j = 0; j < keys.length; j++){
                if(cd[keys[j]] > 0){
                    cd[keys[j]]--;
                    if(cd[keys[j]] <= 0) delete cd[keys[j]];
                }
            }
            if(Object.keys(cd).length === 0) delete _behaviorCooldowns[id];
        }
    }

    // ============ 重置 ============

    function resetAll(){
        _lastBehaviorRound = {};
        _behaviorCooldowns = {};
    }

    // ============ 暴露 ============
    return {
        BEHAVIORS: BEHAVIORS,
        registerBehavior: registerBehavior,
        getBehaviors: getBehaviors,
        canExecuteBehavior: canExecuteBehavior,
        executeBehavior: executeBehavior,
        tick: tick,
        tickCooldowns: tickCooldowns,
        resetAll: resetAll,
        _lastBehaviorRound: _lastBehaviorRound,
        _behaviorCooldowns: _behaviorCooldowns
    };
})();

// ============================================================
// Phase 3.1: 注册第一个AI自主行为 —— 高压力主动冷战
// ============================================================

/**
 * 行为 ID:  cold_war
 * 行为名:  主动冷战
 * 触发条件:
 *   1. npc.stats.stress >= 65        （高压力）
 *   2. npc.status === '内耗' 或 '紧绷'（已在负面情绪状态）
 *   3. npc.stats.friend >= 20        （还有一定好感可消耗）
 * 冷却:    每NPC每5回合最多触发一次
 * 优先级:  10（中等偏高）
 * 效果:
 *   - friend  -3   （疏远关系）
 *   - trust   -2   （信任下降）
 *   - vinegar +2   （醋意积累）
 * 所有数值修改通过 StatSystem.modNpc() 统一写入
 */

AIBehaviorSystem.registerBehavior({
    // 行为标识
    id: 'cold_war',
    // 行为显示名
    label: '主动冷战',

    // 优先级：数值越高越优先执行（当前唯一行为，设为10）
    priority: 10,

    // 冷却回合数：同一NPC执行后需等待5回合才能再次触发
    cooldown: 5,

    /**
     * 触发条件检查
     * @param {Object} npc - NPC对象
     * @returns {boolean} 是否满足触发条件
     */
    condition: function(npc){
        // 安全检查：必须存在stats
        if(!npc || !npc.stats) return false;

        // 条件1: 压力值 >= 65（高压力状态）
        if(npc.stats.stress < 65) return false;

        // 条件2: 状态为 '内耗' 或 '紧绷'（已在负面情绪中）
        if(npc.status !== '内耗' && npc.status !== '紧绷') return false;

        // 条件3: 好感值 >= 20（还有关系可供冷战消耗）
        if(npc.stats.friend < 20) return false;

        // 所有条件满足
        return true;
    },

    /**
     * 行为执行逻辑
     * @param {Object} npc - NPC对象
     * @returns {{ ok:boolean, npcId:number, behavior:string }} 执行结果
     */
    execute: function(npc){
        // ---- 数值修改：全部通过 StatSystem.modNpc() 统一写入 ----

        // 好感值 -3：高压力下对亲近的人产生疏远
        if(typeof StatSystem !== 'undefined'){
            StatSystem.modNpc(npc, 'friend', -3, {
                source: 'ai_behavior',
                type: 'cold_war',
                reason: '高压力主动冷战：疏远关系',
                system: 'ai-behavior'
            });
        } else {
            // 降级兜底（StatSystem不可用时的保护）
            npc.stats.friend = Math.max(0, (npc.stats.friend || 0) - 3);
        }

        // 信任值 -2：冷战状态下的信任侵蚀
        if(typeof StatSystem !== 'undefined'){
            StatSystem.modNpc(npc, 'trust', -2, {
                source: 'ai_behavior',
                type: 'cold_war',
                reason: '高压力主动冷战：信任下降',
                system: 'ai-behavior'
            });
        } else {
            npc.stats.trust = Math.max(0, (npc.stats.trust || 0) - 2);
        }

        // 醋意值 +2：压力转化为对他人关系的敏感
        if(typeof StatSystem !== 'undefined'){
            StatSystem.modNpc(npc, 'vinegar', 2, {
                source: 'ai_behavior',
                type: 'cold_war',
                reason: '高压力主动冷战：醋意积累',
                system: 'ai-behavior'
            });
        } else {
            npc.stats.vinegar = Math.min(100, (npc.stats.vinegar || 0) + 2);
        }

        // ---- 事件通知 ----

        // 发射行为已执行事件（比 npc:behavior 更具体的命名）
        if(typeof EventBus !== 'undefined'){
            try {
                EventBus.emit('npc:behaviorExecuted', {
                    npcId: npc.id,
                    npcName: npc.name || '?',
                    behavior: 'cold_war',
                    label: '主动冷战',
                    stress: npc.stats.stress,
                    status: npc.status,
                    round: (typeof gameState !== 'undefined') ? (gameState.roundCount || 0) : 0
                });
            } catch(e){ /* 静默失败，不影响主流程 */ }
        }

        // DebugMonitor 记录（不受 DEBUG_MODE 限制，由 logBehavior 内部检查）
        if(window.DebugMonitor && DebugMonitor.logBehavior){
            DebugMonitor.logBehavior({
                npcId: npc.id,
                npcName: npc.name || '?',
                behaviorId: 'cold_war',
                behaviorLabel: '主动冷战',
                detail: 'friend-3 trust-2 vinegar+2',
                round: (typeof gameState !== 'undefined') ? (gameState.roundCount || 0) : 0
            });
        }

        // 返回标准结果
        return {
            ok: true,
            npcId: npc.id,
            behavior: 'cold_war'
        };
    }
});
// ============================================================
// Phase 3.2: AI行为生态 — 10个自主行为注册
// 感情类 x5 / 团队类 x3 / 心理类 x2
// ============================================================

// ============ 共享工具函数 ============

/** 安全调用 StatSystem.modNpc（带降级兜底） */
function _safeModNpc(npc, stat, delta, reason, type){
    if(typeof StatSystem !== 'undefined'){
        StatSystem.modNpc(npc, stat, delta, {
            source: 'ai_behavior',
            type: type,
            reason: reason,
            system: 'ai-behavior'
        });
    } else {
        // 降级兜底
        var clamped;
        if(delta > 0){
            clamped = Math.min(100, (npc.stats[stat] || 0) + delta);
        } else {
            clamped = Math.max(0, (npc.stats[stat] || 0) + delta);
        }
        npc.stats[stat] = clamped;
    }
}

/** 发射 npc:behaviorExecuted 事件 */
function _emitBehaviorExecuted(npc, behaviorId, label, extra){
    if(typeof EventBus !== 'undefined'){
        try {
            EventBus.emit('npc:behaviorExecuted', {
                npcId: npc.id,
                npcName: npc.name || '?',
                behavior: behaviorId,
                label: label,
                round: (typeof gameState !== 'undefined') ? (gameState.roundCount || 0) : 0,
                extra: extra || {}
            });
        } catch(e){ /* 静默 */ }
    }
}

/** DebugMonitor 记录行为 */
function _logBehavior(npc, behaviorId, label, detail){
    if(window.DebugMonitor && DebugMonitor.logBehavior){
        DebugMonitor.logBehavior({
            npcId: npc.id,
            npcName: npc.name || '?',
            behaviorId: behaviorId,
            behaviorLabel: label,
            detail: detail,
            round: (typeof gameState !== 'undefined') ? (gameState.roundCount || 0) : 0
        });
    }
}

/** 快捷注册：condition + multi-mod + emit + log */
function _regBehavior(def){
    AIBehaviorSystem.registerBehavior(def);
}

// ============================================================
// [Phase7] 关系记忆写入工具
// ============================================================

/**
 * 安全写入 NPC 长期关系记忆
 * 自动初始化 memory 对象 / 子字段 / 默认值 0
 * 防御: undefined / null / string / NaN / 旧存档缺失
 */
function addMemory(npc, type, targetId, amount){
    // 入参防御
    if(!npc || typeof npc !== 'object' || Array.isArray(npc)) return;
    if(!type || typeof type !== 'string') return;
    if(targetId === undefined || targetId === null) return;
    if(typeof amount !== 'number' || isNaN(amount)) return;

    // 确保 memory 根节点存在
    if(!npc.memory || typeof npc.memory !== 'object' || Array.isArray(npc.memory)){
        npc.memory = {};
    }

    // 确保子槽存在
    var slots = ['trusts','hates','crush','rivals','protectedBy','betrayedBy','awkwardWith','secretBond'];
    if(slots.indexOf(type) === -1) return; // 非法 type
    if(!npc.memory[type] || typeof npc.memory[type] !== 'object' || Array.isArray(npc.memory[type])){
        npc.memory[type] = {};
    }

    // 确保目标值为 number
    var key = String(targetId);
    if(typeof npc.memory[type][key] !== 'number' || isNaN(npc.memory[type][key])){
        npc.memory[type][key] = 0;
    }

    // 写入
    npc.memory[type][key] += amount;
}

/**
 * 从 gameState.npcs 中随机选取一个不同于 npc 的目标
 * 防御: NPC数组为空 / 只有自己 / 非法项
 */
function _pickTarget(npc){
    if(!gameState || !gameState.npcs || gameState.npcs.length === 0) return null;
    var candidates = [];
    for(var i = 0; i < gameState.npcs.length; i++){
        var n = gameState.npcs[i];
        if(!n || typeof n !== 'object' || Array.isArray(n)) continue;
        if(Number(n.id) === Number(npc.id)) continue;
        candidates.push(n);
    }
    if(candidates.length === 0) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
}

// ============================================================
// 【感情类 x5】
// ============================================================

// --- 1. high_love_approach | 高好感主动靠近 ---
_regBehavior({
    id: 'high_love_approach',
    label: '主动靠近',
    priority: 15,
    cooldown: 4,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // love >= 40: 已确认恋爱感情
        if(npc.stats.love < 40) return false;
        // friend >= 50: 基础好感足够
        if(npc.stats.friend < 50) return false;
        // stress < 50: 压力适中才能主动
        if(npc.stats.stress >= 50) return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'friend', 3, '主动靠近：关系升温', 'high_love_approach');
        _safeModNpc(npc, 'love', 2, '主动靠近：恋爱升温', 'high_love_approach');
        _safeModNpc(npc, 'trust', 1, '主动靠近：信任微增', 'high_love_approach');
        _emitBehaviorExecuted(npc, 'high_love_approach', '主动靠近', {friend:3,love:2,trust:1});
        _logBehavior(npc, 'high_love_approach', '主动靠近', 'friend+3 love+2 trust+1');
        return { ok: true, npcId: npc.id, behavior: 'high_love_approach' };
    }
});

// --- 2. secret_crush | 暗恋 ---
_regBehavior({
    id: 'secret_crush',
    label: '暗恋',
    priority: 12,
    cooldown: 5,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // love 25-39: 处于暗恋萌芽阶段
        if(npc.stats.love < 25 || npc.stats.love >= 40) return false;
        // friend >= 40: 有基础好感
        if(npc.stats.friend < 40) return false;
        // vinegar < 30: 尚未被醋意支配
        if(npc.stats.vinegar >= 30) return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'love', 2, '暗恋：情感悄悄滋长', 'secret_crush');
        _safeModNpc(npc, 'friend', 1, '暗恋：默默关注', 'secret_crush');
        _emitBehaviorExecuted(npc, 'secret_crush', '暗恋', {love:2,friend:1});
        _logBehavior(npc, 'secret_crush', '暗恋', 'love+2 friend+1');
        return { ok: true, npcId: npc.id, behavior: 'secret_crush' };
    }
});

// --- 3. avoid_eye_contact | 回避眼神 ---
_regBehavior({
    id: 'avoid_eye_contact',
    label: '回避眼神',
    priority: 11,
    cooldown: 3,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // love >= 30: 有恋爱感情才会介意
        if(npc.stats.love < 30) return false;
        // vinegar >= 40: 醋意足够产生回避行为
        if(npc.stats.vinegar < 40) return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'friend', -1, '回避眼神：关系微微降温', 'avoid_eye_contact');
        _safeModNpc(npc, 'love', 1, '回避眼神：越回避越在意', 'avoid_eye_contact');
        _safeModNpc(npc, 'vinegar', 2, '回避眼神：醋意发酵', 'avoid_eye_contact');
        _emitBehaviorExecuted(npc, 'avoid_eye_contact', '回避眼神', {friend:-1,love:1,vinegar:2});
        _logBehavior(npc, 'avoid_eye_contact', '回避眼神', 'friend-1 love+1 vinegar+2');
        return { ok: true, npcId: npc.id, behavior: 'avoid_eye_contact' };
    }
});

// --- 4. jealous_outburst | 醋意爆发 ---
_regBehavior({
    id: 'jealous_outburst',
    label: '醋意爆发',
    priority: 18,
    cooldown: 5,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // vinegar >= 60: 醋意积累到爆发临界点
        if(npc.stats.vinegar < 60) return false;
        // friend >= 30: 还有关系可影响
        if(npc.stats.friend < 30) return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'friend', -4, '醋意爆发：关系严重受损', 'jealous_outburst');
        _safeModNpc(npc, 'vinegar', -5, '醋意爆发：情绪宣泄后缓解', 'jealous_outburst');
        _safeModNpc(npc, 'trust', -3, '醋意爆发：信任受创', 'jealous_outburst');
        _safeModNpc(npc, 'confidence', -5, '醋意爆发：自我怀疑', 'jealous_outburst');
        // memory: 对目标产生恨意 + 竞争意识
        var target = _pickTarget(npc);
        if(target){
            addMemory(npc, 'hates', target.id, 2);
            addMemory(npc, 'rivals', target.id, 1);
        }
        _emitBehaviorExecuted(npc, 'jealous_outburst', '醋意爆发', {friend:-4,vinegar:-5,trust:-3,confidence:-5});
        _logBehavior(npc, 'jealous_outburst', '醋意爆发', 'friend-4 vinegar-5 trust-3 confidence-5');
        return { ok: true, npcId: npc.id, behavior: 'jealous_outburst' };
    }
});

// --- 5. silent_observe | 沉默观察 ---
_regBehavior({
    id: 'silent_observe',
    label: '沉默观察',
    priority: 8,
    cooldown: 4,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // friend >= 30: 对玩家有一定关注
        if(npc.stats.friend < 30) return false;
        // vinegar >= 30: 在意玩家与他人的互动
        if(npc.stats.vinegar < 30) return false;
        // stress < 40: 心态还平稳时才会暗中观察
        if(npc.stats.stress >= 40) return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'vinegar', 3, '沉默观察：暗中在意加剧醋意', 'silent_observe');
        _safeModNpc(npc, 'love', 1, '沉默观察：偷偷关注加深感情', 'silent_observe');
        _emitBehaviorExecuted(npc, 'silent_observe', '沉默观察', {vinegar:3,love:1});
        _logBehavior(npc, 'silent_observe', '沉默观察', 'vinegar+3 love+1');
        return { ok: true, npcId: npc.id, behavior: 'silent_observe' };
    }
});

// ============================================================
// 【团队类 x3】
// ============================================================

// --- 6. support_teammate | 支持队友 ---
_regBehavior({
    id: 'support_teammate',
    label: '支持队友',
    priority: 14,
    cooldown: 3,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // confidence >= 50: 自信才能支持他人
        if(npc.stats.confidence < 50) return false;
        // stress < 40: 压力低时有余力帮助
        if(npc.stats.stress >= 40) return false;
        // friend >= 40: 对亲近的队友更愿意支持
        if(npc.stats.friend < 40) return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'friend', 2, '支持队友：关系更紧密', 'support_teammate');
        _safeModNpc(npc, 'trust', 2, '支持队友：信任加深', 'support_teammate');
        _safeModNpc(npc, 'confidence', 1, '支持队友：帮助他人也增强自信', 'support_teammate');
        _emitBehaviorExecuted(npc, 'support_teammate', '支持队友', {friend:2,trust:2,confidence:1});
        _logBehavior(npc, 'support_teammate', '支持队友', 'friend+2 trust+2 confidence+1');
        return { ok: true, npcId: npc.id, behavior: 'support_teammate' };
    }
});

// --- 7. practice_together | 一起练习 ---
_regBehavior({
    id: 'practice_together',
    label: '一起练习',
    priority: 13,
    cooldown: 3,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // friend >= 45: 好感足够才会邀请
        if(npc.stats.friend < 45) return false;
        // stress < 55: 压力不至于爆表
        if(npc.stats.stress >= 55) return false;
        // confidence >= 35: 有一定自信才愿意展示
        if(npc.stats.confidence < 35) return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'friend', 2, '一起练习：共同进步的快乐', 'practice_together');
        _safeModNpc(npc, 'stress', -3, '一起练习：释放压力', 'practice_together');
        _safeModNpc(npc, 'confidence', 2, '一起练习：练习成果增强自信', 'practice_together');
        _emitBehaviorExecuted(npc, 'practice_together', '一起练习', {friend:2,stress:-3,confidence:2});
        _logBehavior(npc, 'practice_together', '一起练习', 'friend+2 stress-3 confidence+2');
        return { ok: true, npcId: npc.id, behavior: 'practice_together' };
    }
});

// --- 8. compete_for_center | 争夺C位 ---
_regBehavior({
    id: 'compete_for_center',
    label: '争夺C位',
    priority: 16,
    cooldown: 5,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // confidence >= 45: 有竞争意识
        if(npc.stats.confidence < 45) return false;
        // vinegar >= 35: 看到别人受关注产生竞争心
        if(npc.stats.vinegar < 35) return false;
        // popularity >= 30: 有一定人气基础
        if(npc.stats.popularity < 30) return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'confidence', 3, '争夺C位：竞争激发斗志', 'compete_for_center');
        _safeModNpc(npc, 'vinegar', 3, '争夺C位：竞争加剧醋意', 'compete_for_center');
        _safeModNpc(npc, 'friend', -2, '争夺C位：竞争影响关系', 'compete_for_center');
        _emitBehaviorExecuted(npc, 'compete_for_center', '争夺C位', {confidence:3,vinegar:3,friend:-2});
        _logBehavior(npc, 'compete_for_center', '争夺C位', 'confidence+3 vinegar+3 friend-2');
        return { ok: true, npcId: npc.id, behavior: 'compete_for_center' };
    }
});

// ============================================================
// 【心理类 x2】
// ============================================================

// --- 9. withdraw_social | 社交回避 ---
_regBehavior({
    id: 'withdraw_social',
    label: '社交回避',
    priority: 9,
    cooldown: 4,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // stress >= 55: 压力是回避的主要驱动力
        if(npc.stats.stress < 55) return false;
        // confidence < 40: 低自信加剧社交回避
        if(npc.stats.confidence >= 40) return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'friend', -2, '社交回避：疏远他人', 'withdraw_social');
        _safeModNpc(npc, 'trust', -1, '社交回避：信任退缩', 'withdraw_social');
        _safeModNpc(npc, 'stress', -5, '社交回避：独处缓解压力', 'withdraw_social');
        _safeModNpc(npc, 'dependence', 2, '社交回避：对唯一亲近者依赖加深', 'withdraw_social');
        _emitBehaviorExecuted(npc, 'withdraw_social', '社交回避', {friend:-2,trust:-1,stress:-5,dependence:2});
        _logBehavior(npc, 'withdraw_social', '社交回避', 'friend-2 trust-1 stress-5 dependence+2');
        return { ok: true, npcId: npc.id, behavior: 'withdraw_social' };
    }
});

// --- 10. overtrain | 过度训练 ---
_regBehavior({
    id: 'overtrain',
    label: '过度训练',
    priority: 10,
    cooldown: 4,
    condition: function(npc){
        if(!npc || !npc.stats) return false;
        // stress >= 50: 压力驱动过度训练
        if(npc.stats.stress < 50) return false;
        // confidence >= 30: 有一定自我要求
        if(npc.stats.confidence < 30) return false;
        // status === '内耗': 在内耗状态下用训练麻痹自己
        if(npc.status !== '内耗') return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc, 'stress', 5, '过度训练：身体透支加剧压力', 'overtrain');
        _safeModNpc(npc, 'confidence', -3, '过度训练：疲惫削弱自信', 'overtrain');
        _safeModNpc(npc, 'friend', -1, '过度训练：没时间维护关系', 'overtrain');
        _emitBehaviorExecuted(npc, 'overtrain', '过度训练', {stress:5,confidence:-3,friend:-1});
        _logBehavior(npc, 'overtrain', '过度训练', 'stress+5 confidence-3 friend-1');
        return { ok: true, npcId: npc.id, behavior: 'overtrain' };
    }
});

// ============================================================
// Phase 6: 新增10个AI行为 — 感情4 / 团队3 / 黑化3
// ============================================================

// 【感情类 x4】

_regBehavior({
    id: 'protect_partner', label: '护短行为', priority: 17, cooldown: 5,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.friend<50)return false;
        if(npc.stats.vinegar<20)return false;
        if(npc.stats.stress>60)return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc,'friend',2,'护短：关系更铁','protect_partner');
        _safeModNpc(npc,'trust',3,'护短：信任飙升','protect_partner');
        _safeModNpc(npc,'vinegar',-3,'护短：醋意转化为保护欲','protect_partner');
        // memory: 目标记住被保护 + npc 建立信任
        var target = _pickTarget(npc);
        if(target){
            addMemory(target, 'protectedBy', npc.id, 3);
            addMemory(npc, 'trusts', target.id, 2);
        }
        _emitBehaviorExecuted(npc,'protect_partner','护短行为',{friend:2,trust:3,vinegar:-3});
        _logBehavior(npc,'protect_partner','护短行为','friend+2 trust+3 vinegar-3');
        return{ok:true,npcId:npc.id,behavior:'protect_partner'};
    }
});

_regBehavior({
    id: 'fake_distance', label: '假装疏远', priority: 10, cooldown: 3,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.love<35)return false;
        if(npc.stats.vinegar<30)return false;
        if(npc.stats.friend<35)return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc,'friend',-1,'假装疏远：表面降温','fake_distance');
        _safeModNpc(npc,'love',2,'假装疏远：越压抑越在意','fake_distance');
        _safeModNpc(npc,'vinegar',2,'假装疏远：内心焦灼','fake_distance');
        // memory: 与目标产生尴尬关系
        var target = _pickTarget(npc);
        if(target){
            addMemory(npc, 'awkwardWith', target.id, 1);
        }
        _emitBehaviorExecuted(npc,'fake_distance','假装疏远',{friend:-1,love:2,vinegar:2});
        _logBehavior(npc,'fake_distance','假装疏远','friend-1 love+2 vinegar+2');
        return{ok:true,npcId:npc.id,behavior:'fake_distance'};
    }
});

_regBehavior({
    id: 'emotional_breakdown', label: '情绪崩溃', priority: 19, cooldown: 7,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.stress<75)return false;
        if(npc.stats.confidence>25)return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc,'stress',-8,'崩溃：情绪宣泄','emotional_breakdown');
        _safeModNpc(npc,'confidence',-5,'崩溃：自我否定','emotional_breakdown');
        _safeModNpc(npc,'friend',-3,'崩溃：推开所有人','emotional_breakdown');
        _safeModNpc(npc,'trust',-2,'崩溃：不再信任','emotional_breakdown');
        _emitBehaviorExecuted(npc,'emotional_breakdown','情绪崩溃',{stress:-8,confidence:-5,friend:-3});
        _logBehavior(npc,'emotional_breakdown','情绪崩溃','stress-8 confidence-5 friend-3');
        return{ok:true,npcId:npc.id,behavior:'emotional_breakdown'};
    }
});

_regBehavior({
    id: 'late_night_chat', label: '深夜谈心', priority: 13, cooldown: 4,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.friend<45)return false;
        if(npc.stats.stress>55&&npc.stats.stress<75)return true;
        if(npc.stats.love>30)return true;
        return false;
    },
    execute: function(npc){
        _safeModNpc(npc,'friend',3,'深夜谈心：关系升温','late_night_chat');
        _safeModNpc(npc,'trust',2,'深夜谈心：敞开心扉','late_night_chat');
        _safeModNpc(npc,'stress',-4,'深夜谈心：释放压力','late_night_chat');
        // memory: 建立秘密羁绊 + 信任
        var target = _pickTarget(npc);
        if(target){
            addMemory(npc, 'secretBond', target.id, 2);
            addMemory(npc, 'trusts', target.id, 1);
        }
        _emitBehaviorExecuted(npc,'late_night_chat','深夜谈心',{friend:3,trust:2,stress:-4});
        _logBehavior(npc,'late_night_chat','深夜谈心','friend+3 trust+2 stress-4');
        return{ok:true,npcId:npc.id,behavior:'late_night_chat'};
    }
});

// 【团队类 x3】

_regBehavior({
    id: 'lead_training', label: '带队练习', priority: 15, cooldown: 4,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.confidence<55)return false;
        if(npc.stats.stress>45)return false;
        if(npc.stats.friend<35)return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc,'confidence',3,'带队：领袖气质','lead_training');
        _safeModNpc(npc,'friend',2,'带队：凝聚力','lead_training');
        _safeModNpc(npc,'stress',-2,'带队：分散压力','lead_training');
        _emitBehaviorExecuted(npc,'lead_training','带队练习',{confidence:3,friend:2,stress:-2});
        _logBehavior(npc,'lead_training','带队练习','confidence+3 friend+2 stress-2');
        return{ok:true,npcId:npc.id,behavior:'lead_training'};
    }
});

_regBehavior({
    id: 'hidden_competition', label: '暗中较劲', priority: 14, cooldown: 3,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.confidence<40)return false;
        if(npc.stats.vinegar<25)return false;
        if(npc.stats.popularity<25)return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc,'confidence',2,'较劲：激发斗志','hidden_competition');
        _safeModNpc(npc,'vinegar',2,'较劲：不甘落后','hidden_competition');
        _safeModNpc(npc,'friend',-1,'较劲：微妙关系','hidden_competition');
        // memory: 对目标产生竞争意识
        var target = _pickTarget(npc);
        if(target){
            addMemory(npc, 'rivals', target.id, 2);
        }
        _emitBehaviorExecuted(npc,'hidden_competition','暗中较劲',{confidence:2,vinegar:2,friend:-1});
        _logBehavior(npc,'hidden_competition','暗中较劲','confidence+2 vinegar+2 friend-1');
        return{ok:true,npcId:npc.id,behavior:'hidden_competition'};
    }
});

_regBehavior({
    id: 'group_support', label: '团体支援', priority: 12, cooldown: 3,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.confidence<35)return false;
        if(npc.stats.stress>50)return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc,'friend',3,'团体支援：全员好感','group_support');
        _safeModNpc(npc,'trust',1,'团体支援：互信','group_support');
        _safeModNpc(npc,'confidence',1,'团体支援：集体自信','group_support');
        _emitBehaviorExecuted(npc,'group_support','团体支援',{friend:3,trust:1,confidence:1});
        _logBehavior(npc,'group_support','团体支援','friend+3 trust+1 confidence+1');
        return{ok:true,npcId:npc.id,behavior:'group_support'};
    }
});

// 【黑化类 x3】

_regBehavior({
    id: 'manipulate_teammate', label: '拿捏队友', priority: 16, cooldown: 6,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.vinegar<50)return false;
        if(npc.stats.confidence<40)return false;
        if(npc.stats.friend<30)return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc,'friend',-2,'拿捏：关系操控','manipulate_teammate');
        _safeModNpc(npc,'vinegar',-4,'拿捏：情绪操控后缓解','manipulate_teammate');
        _safeModNpc(npc,'trust',-3,'拿捏：信任被利用','manipulate_teammate');
        _emitBehaviorExecuted(npc,'manipulate_teammate','拿捏队友',{friend:-2,vinegar:-4,trust:-3});
        _logBehavior(npc,'manipulate_teammate','拿捏队友','friend-2 vinegar-4 trust-3');
        return{ok:true,npcId:npc.id,behavior:'manipulate_teammate'};
    }
});

_regBehavior({
    id: 'silent_control', label: '暗中掌控', priority: 11, cooldown: 5,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.vinegar<45)return false;
        if(npc.stats.confidence<35)return false;
        if(npc.stats.stress>60)return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc,'vinegar',2,'掌控：醋意发酵','silent_control');
        _safeModNpc(npc,'dependence',3,'掌控：加深对方依赖','silent_control');
        _safeModNpc(npc,'friend',-1,'掌控：隐形施压','silent_control');
        _emitBehaviorExecuted(npc,'silent_control','暗中掌控',{vinegar:2,dependence:3,friend:-1});
        _logBehavior(npc,'silent_control','暗中掌控','vinegar+2 dependence+3 friend-1');
        return{ok:true,npcId:npc.id,behavior:'silent_control'};
    }
});

_regBehavior({
    id: 'resource_monopoly', label: '资源垄断', priority: 17, cooldown: 7,
    condition: function(npc){
        if(!npc||!npc.stats)return false;
        if(npc.stats.confidence<50)return false;
        if(npc.stats.popularity<35)return false;
        if(npc.stats.vinegar<30)return false;
        return true;
    },
    execute: function(npc){
        _safeModNpc(npc,'confidence',4,'垄断：强化地位','resource_monopoly');
        _safeModNpc(npc,'vinegar',3,'垄断：排他性竞争','resource_monopoly');
        _safeModNpc(npc,'friend',-3,'垄断：损害关系','resource_monopoly');
        _safeModNpc(npc,'trust',-2,'垄断：信任崩塌','resource_monopoly');
        _emitBehaviorExecuted(npc,'resource_monopoly','资源垄断',{confidence:4,vinegar:3,friend:-3});
        _logBehavior(npc,'resource_monopoly','资源垄断','confidence+4 vinegar+3 friend-3');
        return{ok:true,npcId:npc.id,behavior:'resource_monopoly'};
    }
});

// 全局暴露
window.AIBehaviorSystem = AIBehaviorSystem;
