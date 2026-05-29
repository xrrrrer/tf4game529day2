// === js/ai-state-machine.js — AI状态机 v1.0 ===
// Phase 4: 多条件状态判定 + hiddenTraits联动 + 冷却 + 单回合限变
// 加载顺序: 在 ai-director.js 之后、game-engine.js 之前

var AIStateMachine = (function(){
    'use strict';

    // ============ 状态定义 ============
    var STATES = {
        stable: {
            id: 'stable',
            label: '稳健',
            condition: function(npc){
                var s = npc.stats;
                return s.stress < 30 && s.vinegar < 30;
            },
            behavior: 'normal interaction',
            priority: 0
        },
        sensitive: {
            id: 'sensitive',
            label: '微内耗',
            condition: function(npc){
                var s = npc.stats;
                return s.stress > 45 || (typeof StatSystem !== 'undefined' ? StatSystem.getEffectNpc(npc, 'inferiority') : 0) > 50;
            },
            behavior: 'emotionally sensitive',
            priority: 1
        },
        internal_conflict: {
            id: 'internal_conflict',
            label: '内耗',
            condition: function(npc){
                var s = npc.stats;
                return s.stress > 65 || (typeof StatSystem !== 'undefined' ? StatSystem.getEffectNpc(npc, 'paranoid') : 0) > 60;
            },
            behavior: 'avoidance and instability',
            priority: 2
        },
        tense: {
            id: 'tense',
            label: '紧绷',
            condition: function(npc){
                var s = npc.stats;
                return s.vinegar > 60 || (typeof StatSystem !== 'undefined' ? StatSystem.getEffectNpc(npc, 'possessive') : 0) > 70;
            },
            behavior: 'aggressive and competitive',
            priority: 3,
            cooldown: 3  // 进入紧绷后需3回合冷却才能退出
        },
        collapse_edge: {
            id: 'collapse_edge',
            label: '崩溃边缘',
            condition: function(npc){
                var s = npc.stats;
                return s.stress > 85 && (typeof StatSystem !== 'undefined' ? StatSystem.getEffectNpc(npc, 'paranoid') : 0) > 75;
            },
            behavior: 'extreme actions and dangerous events',
            priority: 4,
            cooldown: 5  // 崩溃后5回合冷却
        }
    };

    // 优先级排序（数字越大越优先判定）
    var STATE_PRIORITY_ORDER = ['collapse_edge','tense','internal_conflict','sensitive','stable'];

    // ============ 冷却追踪 ============
    var _cooldowns = {};       // npcId → { stateId: remainingRounds }
    var _lastStateChange = {}; // npcId → roundNumber（防止同回合多次切换）
    // Phase2: 事件驱动评估追踪（防死循环）
    var _lastEvaluateRound = {}; // npcId → roundNumber（每NPC每回合最多1次事件驱动评估）
    // Phase2: 触发评估的stat白名单
    var EVAL_TRIGGER_STATS = ['love','stress','trust','friend','vinegar','jealousy','mental'];

    // ============ Phase2: 事件驱动评估 ============

    /**
     * 监听 npc:statChanged，自动触发状态评估
     * 防死循环：_lastEvaluateRound 确保每NPC每回合最多评估1次
     */
    function _onNpcStatChanged(payload){
        if(!payload || !payload.npcId || !payload.stat) return;
        // 仅白名单stat触发
        if(EVAL_TRIGGER_STATS.indexOf(payload.stat) === -1) return;
        var currentRound = 0;
        try { if(typeof gameState !== 'undefined') currentRound = gameState.roundCount || 0; } catch(e){}
        // 防死循环：每NPC每回合最多1次事件驱动评估
        if(_lastEvaluateRound[payload.npcId] && _lastEvaluateRound[payload.npcId] >= currentRound) return;
        _lastEvaluateRound[payload.npcId] = currentRound;
        // 查找NPC并评估
        if(!gameState || !gameState.npcs) return;
        var npc = null;
        for(var i = 0; i < gameState.npcs.length; i++){
            if(Number(gameState.npcs[i].id) === Number(payload.npcId)){
                npc = gameState.npcs[i];
                break;
            }
        }
        if(!npc) return;
        evaluateNpc(npc);
    }

    /** 初始化Phase2事件监听（幂等） */
    function _initPhase2Listener(){
        if(_phase2Initialized) return;
        _phase2Initialized = true;
        if(typeof EventBus !== 'undefined'){
            EventBus.on('npc:statChanged', _onNpcStatChanged);
        }
    }
    var _phase2Initialized = false;

    // ============ 核心判定 ============

    /**
     * 评估单个NPC的AI状态
     * @returns {{ oldState, newState, changed }} | null
     */
    function evaluateNpc(npc){
        if(!npc || !npc.stats) return null;
        var npcId = npc.id;
        var oldState = npc.status || '稳健';
        var currentRound = 0;
        try { if(typeof gameState !== 'undefined') currentRound = gameState.roundCount || 0; } catch(e){}

        // 规则1: 同回合最多变一次
        if(_lastStateChange[npcId] && _lastStateChange[npcId] >= currentRound){
            return { oldState: oldState, newState: oldState, changed: false, reason: '同回合已变' };
        }

        // 按优先级依次判定
        for(var i = 0; i < STATE_PRIORITY_ORDER.length; i++){
            var stateId = STATE_PRIORITY_ORDER[i];
            var stateDef = STATES[stateId];
            if(!stateDef) continue;

            // 冷却检查
            if(_cooldowns[npcId] && _cooldowns[npcId][stateId] && _cooldowns[npcId][stateId] > 0){
                // 冷却中，不能主动进入该状态
                if(stateDef.label !== oldState) continue;
            }

            // 条件判定
            var matches = false;
            try { matches = stateDef.condition(npc); } catch(e){ matches = false; }

            if(matches){
                var newState = stateDef.label;
                // Patch11: 避免频繁横跳 — 同状态不处理
                if(newState === oldState){
                    return { oldState: oldState, newState: newState, changed: false };
                }

                // Patch12: 状态阻尼 — 防止瞬间跳极端
                var transitionPenalty = {
                    '稳健': 0, '微内耗': 1, '内耗': 2, '紧绷': 3, '崩溃边缘': 5
                };
                var oldPenalty = transitionPenalty[oldState] || 0;
                var newPenalty = transitionPenalty[newState] || 0;
                // 跳跃 ≥ 3级需要额外条件（stress > 70 且无冷却保护）
                if(Math.abs(newPenalty - oldPenalty) >= 3){
                    if(!npc.stats || npc.stats.stress < 70){
                        // 不满足额外条件，降级为次极端状态
                        if(oldPenalty < 3){
                            newState = '内耗';
                        } else {
                            continue; // 跳过此次匹配
                        }
                    }
                }

                // 记录状态变更
                _lastStateChange[npcId] = currentRound;

                // 设置冷却（如果是极端状态）
                if(stateDef.cooldown){
                    if(!_cooldowns[npcId]) _cooldowns[npcId] = {};
                    _cooldowns[npcId][stateId] = stateDef.cooldown;
                }

                npc.status = newState;
                // DebugMonitor: 状态切换日志
                if(window.DebugMonitor && DebugMonitor.logStateChange){
                    DebugMonitor.logStateChange({npcId:npcId,npcName:npc.name||'?',oldState:oldState,newState:newState,round:currentRound});
                }
                return {
                    oldState: oldState,
                    newState: newState,
                    changed: true,
                    reason: '条件匹配: ' + stateId,
                    behavior: stateDef.behavior,
                    priority: stateDef.priority
                };
            }
        }

        // 无匹配 → 回退到 stable
        if(oldState !== '稳健'){
            _lastStateChange[npcId] = currentRound;
            npc.status = '稳健';
            return { oldState: oldState, newState: '稳健', changed: true, reason: '回退稳定' };
        }
        return { oldState: oldState, newState: '稳健', changed: false };
    }

    /**
     * 评估所有NPC状态（每回合调用）
     * @returns {Array} 状态变更列表
     */
    function evaluateAll(){
        if(!gameState || !gameState.npcs) return [];
        var changes = [];
        gameState.npcs.forEach(function(npc){
            var result = evaluateNpc(npc);
            if(result && result.changed){
                changes.push({
                    npcId: npc.id,
                    npcName: npc.name,
                    oldState: result.oldState,
                    newState: result.newState,
                    reason: result.reason,
                    behavior: result.behavior
                });
            }
        });
        return changes;
    }

    // ============ 冷却推进 ============

    /** 每回合推进冷却 */
    function tickCooldowns(){
        var npcIds = Object.keys(_cooldowns);
        for(var i = 0; i < npcIds.length; i++){
            var id = npcIds[i];
            var states = _cooldowns[id];
            var stateKeys = Object.keys(states);
            for(var j = 0; j < stateKeys.length; j++){
                if(states[stateKeys[j]] > 0){
                    states[stateKeys[j]]--;
                    if(states[stateKeys[j]] <= 0) delete states[stateKeys[j]];
                }
            }
            if(Object.keys(states).length === 0) delete _cooldowns[id];
        }
    }

    // ============ 查询 ============

    function getStateDef(stateLabel){
        for(var k in STATES){
            if(STATES[k].label === stateLabel) return STATES[k];
        }
        return null;
    }

    function getCooldown(npcId, stateId){
        if(_cooldowns[npcId]) return _cooldowns[npcId][stateId] || 0;
        return 0;
    }

    function resetCooldowns(){
        _cooldowns = {};
        _lastStateChange = {};
    }

    // ============ 兼容旧 applyVinegarStatus ============

    /**
     * 替代旧的 applyVinegarStatus，通过状态机判定
     * 保留旧函数签名兼容性
     */
    function applyVinegarStatusCompat(npc, delta){
        if(!npc || !npc.stats) return false;
        // vinegar 变更已由 executeSettlement + StatSystem 处理
        // 状态由 evaluateNpc 统一判定
        var result = evaluateNpc(npc);
        return result ? result.changed : false;
    }

    return {
        STATES: STATES,
        STATE_PRIORITY_ORDER: STATE_PRIORITY_ORDER,
        evaluateNpc: evaluateNpc,
        evaluateAll: evaluateAll,
        tickCooldowns: tickCooldowns,
        getStateDef: getStateDef,
        getCooldown: getCooldown,
        resetCooldowns: resetCooldowns,
        applyVinegarStatusCompat: applyVinegarStatusCompat,
        _cooldowns: _cooldowns,
        _lastStateChange: _lastStateChange,
        // Phase2: 事件驱动评估
        _lastEvaluateRound: _lastEvaluateRound,
        EVAL_TRIGGER_STATS: EVAL_TRIGGER_STATS,
        _onNpcStatChanged: _onNpcStatChanged,
        initPhase2Listener: _initPhase2Listener
    };
})();

// Phase2: 自动注册事件监听（在EventBus可用时）
if(typeof EventBus !== 'undefined'){
    AIStateMachine.initPhase2Listener();
}
// 全局暴露
window.AIStateMachine = AIStateMachine;
