// === js/debug-monitor.js — 开发者调试系统 v1.0 ===
// Phase 7-prep: 全量可关闭，默认 window.DEBUG_MODE = false
// 加载顺序: 最后加载（在 game-engine.js 之后）

(function(){
    'use strict';

    // ============ 全局开关（默认关闭） ============
    window.DEBUG_MODE = window.DEBUG_MODE || false;

    // ============ 内部状态 ============
    var _snapshots = [];        // NPC快照历史 ← Patch1
    var _decayLog = [];         // equilibriumDecay日志 ← Patch2
    var _eventLog = [];         // E01-E08事件日志 ← Patch3
    var _stateLog = [];         // AI状态切换日志 ← Patch5
    var _softCapHits = {};      // SoftCap命中计数 ← Patch2
    var _clampHits = 0;         // clamp触发计数 ← Patch2
    var _maxLogSize = 100;
    // Phase2: 事件流追踪
    var _statFlowLog = [];      // 按时间序的 statChanged 事件
    var _flowMaxSize = 200;
    // Phase3: 行为系统日志
    var _behaviorLog = [];      // AI行为执行日志

    // ============ 开关检查 ============
    function _isOn(){ return !!window.DEBUG_MODE; }
    function _safePush(arr, item){
        if(!_isOn()) return;
        arr.push(item);
        if(arr.length > _maxLogSize) arr.shift();
    }

    // ============ Patch1: NPC实时状态快照 ============

    /** Proxy-safe getter */
    function safeGet(obj, key, fallback){
        if(obj === null || obj === undefined) return fallback;
        try {
            var v = obj[key];
            return (v === undefined || v === null) ? fallback : v;
        } catch(e){
            return fallback;
        }
    }

    function _findNpc(npcId){
        if(!gameState || !gameState.npcs) return null;
        for(var i = 0; i < gameState.npcs.length; i++){
            var n = gameState.npcs[i];
            if(Number(n.id) === Number(npcId)) return n;
        }
        return null;
    }

    /**
     * snapshotNpc — 始终返回对象，兼容 Proxy/普通 NPC
     * @param {number|object} npcId — ID数字或NPC对象
     */
    function snapshotNpc(npcId){
        var npc = (typeof npcId === 'object' && npcId !== null) ? npcId : _findNpc(npcId);
        if(!npc){
            console.warn('[DebugMonitor] NPC不存在:', npcId);
            return { id: Number(npcId)||0, name:'?', status:'?', stats:{}, traits:{}, imprint:{}, memories:[], _error:'NPC_NOT_FOUND' };
        }
        // 统一通过 safeGet 读取，兼容 Proxy + getter + 普通对象
        var s = safeGet(npc, 'stats', null);
        var snap = {
            id: Number(safeGet(npc, 'id', 0)),
            name: safeGet(npc, 'name', '?'),
            emoji: safeGet(npc, 'emoji', ''),
            status: safeGet(npc, 'status', '?'),
            stats: {
                friend:    s ? safeGet(s,'friend',0)    : safeGet(npc,'friend',0),
                love:      s ? safeGet(s,'love',0)      : safeGet(npc,'love',0),
                vinegar:   s ? safeGet(s,'vinegar',0)   : safeGet(npc,'vinegar',0),
                stress:    s ? safeGet(s,'stress',0)    : safeGet(npc,'stress',0),
                confidence:s ? safeGet(s,'confidence',0): safeGet(npc,'confidence',0),
                trust:     s ? safeGet(s,'trust',0)     : (safeGet(npc,'relationship',null) ? safeGet(npc.relationship,'trust',0) : 0),
                dependence:s ? safeGet(s,'dependence',0): (safeGet(npc,'relationship',null) ? safeGet(npc.relationship,'dependence',0) : 0),
                cpLove:    s ? safeGet(s,'cpLove',0)    : safeGet(npc,'cpLove',0),
                cpStable:  s ? safeGet(s,'cpStable',0)  : safeGet(npc,'cpStable',0),
                cpConflict:s ? safeGet(s,'cpConflict',0): safeGet(npc,'cpConflict',0),
                popularity:s ? safeGet(s,'popularity',0): safeGet(npc,'popularity',0)
            },
            traits: (typeof StatSystem !== 'undefined') ? {
                possessive:   StatSystem.getEffectNpc(npc, 'possessive')   || 0,
                inferiority:  StatSystem.getEffectNpc(npc, 'inferiority')  || 0,
                paranoid:     StatSystem.getEffectNpc(npc, 'paranoid')     || 0,
                peoplePleaser:StatSystem.getEffectNpc(npc, 'peoplePleaser')|| 0
            } : { possessive:0, inferiority:0, paranoid:0, peoplePleaser:0 },
            imprint: {
                possessive:   safeGet(safeGet(npc,'imprint',{}), 'possessive', 0),
                inferiority:  safeGet(safeGet(npc,'imprint',{}), 'inferiority', 0),
                paranoid:     safeGet(safeGet(npc,'imprint',{}), 'paranoid', 0),
                peoplePleaser:safeGet(safeGet(npc,'imprint',{}), 'peoplePleaser', 0)
            },
            memories: (function(){
                var m = safeGet(npc, 'memories', null);
                return (m && Array.isArray(m)) ? m.slice(-5) : [];
            })(),
            round: _safeRound(),
            time: Date.now()
        };
        if(_isOn()) _safePush(_snapshots, snap);
        return snap;
    }

    function snapshotAll(){
        if(!_isOn()) return [];
        if(!gameState || !gameState.npcs) return [];
        var snaps = [];
        gameState.npcs.forEach(function(n){ snaps.push(snapshotNpc(n)); });
        return snaps;
    }

    function getLastSnapshot(npcId){
        for(var i = _snapshots.length-1; i >= 0; i--){
            if(_snapshots[i].id === npcId) return _snapshots[i];
        }
        return null;
    }

    // ============ Patch2: 生命周期监控 ============

    function logDecay(info){
        if(!_isOn()) return;
        var entry;
        // 兼容旧式(logDecay(npcId, stat, old, new, type))和新式(logDecay({...}))
        if(typeof info === 'object' && info !== null && !Array.isArray(info) && arguments.length === 1){
            entry = { npcId:info.npcId, npcName:info.npcName||'?', stat:info.stat, oldVal:info.before, newVal:info.after, delta:info.decay||(info.after-info.before), type:'decay', round:info.round||_safeRound(), time:Date.now() };
        } else {
            entry = { npcId:arguments[0], stat:arguments[1], oldVal:arguments[2], newVal:arguments[3], delta:arguments[4]-arguments[3]||arguments[2]-arguments[3], type:arguments[4]||'decay', round:_safeRound(), time:Date.now() };
        }
        _safePush(_decayLog, entry);
    }

    function logSoftCapHit(statName, rawVal, cappedVal){
        if(!_isOn()) return;
        _softCapHits[statName] = (_softCapHits[statName] || 0) + 1;
        var entry = { stat:statName, raw:rawVal, capped:cappedVal, round:_safeRound(), time:Date.now() };
        _safePush(_decayLog, entry);
    }

    function logClamp(statName, rawVal, clampedVal){
        if(!_isOn()) return;
        _clampHits++;
    }

    function getDecayLog(lastN){ lastN = lastN || 20; return _decayLog.slice(-lastN); }
    function getSoftCapStats(){ return Object.assign({}, _softCapHits); }
    function getClampHits(){ return _clampHits; }

    // ============ Patch3: Event调试 ============

    function logEvent(info, npc, formula, before, after){
        if(!_isOn()) return;
        var entry;
        if(typeof info === 'object' && info !== null && arguments.length === 1){
            entry = { eventType:info.stat||'stat_change', npcId:info.npcId||null, npcName:info.npcName||'?', formula:'modNpc('+info.stat+')', before:info.before, after:info.after, delta:info.delta, reason:info.reason||'', round:info.round||_safeRound(), time:Date.now() };
        } else {
            entry = { eventType:info, npcId:npc?Number(npc.id):null, npcName:npc?safeGet(npc,'name','?'):'?', formula:formula, before:before, after:after, round:_safeRound(), time:Date.now() };
        }
        _safePush(_eventLog, entry);
    }

    function getEventLog(lastN){ lastN = lastN || 20; return _eventLog.slice(-lastN); }

    // ============ Phase2: 事件流追踪 ============

    /** 记录 statChanged 事件到事件流（由EventBus或modNpc直接调用） */
    function _onStatFlowEvent(payload){
        // 始终记录（不受_isOn限制），因为 getEventFlow 需要数据
        var entry = {
            npcId: payload.npcId,
            npcName: payload.npcName || '?',
            stat: payload.stat,
            oldValue: payload.oldValue,
            newValue: payload.newValue,
            delta: payload.delta,
            source: payload.source || 'unknown',
            reason: payload.reason || '',
            round: payload.round || _safeRound(),
            time: Date.now()
        };
        _statFlowLog.push(entry);
        if(_statFlowLog.length > _flowMaxSize) _statFlowLog.shift();
        // 同时写入 eventLog 供 Debug 面板查看
        if(_isOn()) _safePush(_eventLog, { eventType: 'stat_change', npcId: payload.npcId, npcName: payload.npcName, formula: 'npc:statChanged(' + payload.stat + ')', before: payload.oldValue, after: payload.newValue, delta: payload.delta, reason: payload.reason, round: payload.round });
    }

    /**
     * 获取指定NPC本回合的事件流
     * @param {number} npcId
     * @returns {{ npcId, npcName, round, statChanges: [], stateChanges: [], chainSummary: string }}
     */
    function getEventFlow(npcId){
        var currentRound = _safeRound();
        var statChanges = [];
        var stateChanges = [];
        // 从 statFlowLog 过滤本NPC本回合变化
        for(var i = 0; i < _statFlowLog.length; i++){
            var e = _statFlowLog[i];
            if(Number(e.npcId) === Number(npcId) && e.round === currentRound){
                statChanges.push({
                    stat: e.stat,
                    from: e.oldValue,
                    to: e.newValue,
                    delta: e.delta,
                    source: e.source,
                    reason: e.reason
                });
            }
        }
        // 从 stateLog 过滤本NPC本回合状态变化
        for(var j = 0; j < _stateLog.length; j++){
            var s = _stateLog[j];
            if(Number(s.npcId) === Number(npcId) && s.round === currentRound){
                stateChanges.push({
                    oldState: s.oldState,
                    newState: s.newState,
                    reason: s.reason
                });
            }
        }
        // 构建链式摘要
        var chainParts = [];
        if(statChanges.length > 0){
            chainParts.push(statChanges.length + '次数值变化');
        }
        if(stateChanges.length > 0){
            chainParts.push(stateChanges.length + '次状态切换');
        }
        // 查找NPC名称
        var npcName = '?';
        var npc = _findNpc(npcId);
        if(npc) npcName = safeGet(npc, 'name', '?');
        return {
            npcId: npcId,
            npcName: npcName,
            round: currentRound,
            statChanges: statChanges,
            stateChanges: stateChanges,
            chainSummary: chainParts.length > 0 ? chainParts.join(' → ') : '本回合无变化'
        };
    }

    /** 注册EventBus监听（幂等） */
    function _initFlowListener(){
        if(_flowListenerRegistered) return;
        _flowListenerRegistered = true;
        if(typeof EventBus !== 'undefined'){
            EventBus.on('npc:statChanged', _onStatFlowEvent);
        }
    }
    var _flowListenerRegistered = false;

    // ============ Patch4: Memory调试 ============

    function dumpMemory(npc){
        if(!npc) return { memories:[], consolidated:0, unconsolidated:0, totalImpact:0 };
        var mems = safeGet(npc, 'memories', []);
        if(!Array.isArray(mems)) mems = [];
        var c = 0, uc = 0, ti = 0;
        mems.forEach(function(m){
            if(m.consolidated) c++; else uc++;
            ti += m.impact || 0;
        });
        return {
            memories: mems.slice(-10),
            consolidated: c,
            unconsolidated: uc,
            totalImpact: ti,
            recentBias: mems.length > 0 ? ti / mems.length : 0
        };
    }

    // ============ Patch5: AI状态机调试 ============

    function logStateChange(info){
        if(!_isOn()) return;
        var entry;
        if(typeof info === 'object' && info !== null && arguments.length === 1){
            entry = { npcId:info.npcId, npcName:info.npcName||'?', oldState:info.oldState, newState:info.newState, reason:info.reason||'', cooldownRemaining:info.cooldownRemaining||0, transitionPenalty:info.transitionPenalty||0, round:info.round||_safeRound(), time:Date.now() };
        } else {
            entry = { npcId:arguments[0], npcName:arguments[1]||'?', oldState:arguments[2], newState:arguments[3], reason:arguments[4]||'', cooldownRemaining:arguments[5]||0, transitionPenalty:arguments[6]||0, round:_safeRound(), time:Date.now() };
        }
        _safePush(_stateLog, entry);
    }

    function getStateLog(lastN){ lastN = lastN || 20; return _stateLog.slice(-lastN); }

    // ============ Phase3: AI行为调试 ============

    function logBehavior(info){
        if(!_isOn()) return;
        var entry;
        if(typeof info === 'object' && info !== null && arguments.length === 1){
            entry = { npcId:info.npcId, npcName:info.npcName||'?', behaviorId:info.behaviorId, behaviorLabel:info.behaviorLabel||info.behaviorId, round:info.round||_safeRound(), time:Date.now() };
        } else {
            entry = { npcId:arguments[0], npcName:arguments[1]||'?', behaviorId:arguments[2], behaviorLabel:arguments[3]||arguments[2], round:_safeRound(), time:Date.now() };
        }
        _safePush(_behaviorLog, entry);
    }

    function getBehaviorLog(lastN){ lastN = lastN || 20; return _behaviorLog.slice(-lastN); }

    // ============ 全局报告 ============

    /** 生成完整调试报告（控制台） */
    function report(){
        console.group('%c🔍 TF4 Debug Report (Round '+_safeRound()+') %c'+(window.DEBUG_MODE?'ON':'OFF'), 'color:#c084fc','color:#888');
        console.log('Snapshots:', _snapshots.length);
        console.log('Decay Log:', _decayLog.length, 'entries');
        console.log('SoftCap Hits:', _softCapHits);
        console.log('Clamp Hits:', _clampHits);
        console.log('Event Log:', _eventLog.length, 'entries');
        console.log('State Changes:', _stateLog.length, 'entries');
        if(_snapshots.length > 0){
            console.log('Last NPC Snapshot:', _snapshots[_snapshots.length-1]);
        }
        console.groupEnd();
    }

    /** NPC详情面板（控制台） */
    function inspectNpc(npcId){
        var npc = _findNpc(npcId);
        if(!npc){ console.warn('[DebugMonitor] NPC不存在:', npcId); return null; }
        var snap = snapshotNpc(npc);
        var mem = dumpMemory(npc);
        var emoji = safeGet(npc,'emoji','');
        var name = safeGet(npc,'name','?');
        var status = safeGet(npc,'status','?');
        console.group('%c👤 '+emoji+' '+name+' ('+status+')', 'color:#60a5fa');
        console.table(snap.stats);
        console.log('Traits effect:', snap.traits);
        console.log('Imprint base:', snap.imprint);
        console.log('Memory:', mem);
        if(typeof AIStateMachine !== 'undefined'){
            console.log('Cooldowns:', AIStateMachine._cooldowns[npcId] || {});
        }
        console.groupEnd();
        return snap;
    }

    // ============ 生命周期hook（供外部调用） ============

    function onRoundTick(worldStats){
        if(!_isOn()) return;
        // 每秒最多拍一次快照
        var now = Date.now();
        if(_snapshots.length > 0 && now - _snapshots[_snapshots.length-1].time < 1000) return;
        snapshotAll();
    }

    // ============ 工具 ============
    function _safeRound(){
        try { if(typeof gameState !== 'undefined') return gameState.roundCount || 0; } catch(e){}
        return 0;
    }
    function resetAll(){
        _snapshots = []; _decayLog = []; _eventLog = []; _stateLog = [];
        _softCapHits = {}; _clampHits = 0;
    }

    // ============ 暴露全局 ============
    window.DebugMonitor = {
        // 开关
        isOn: _isOn,
        // NPC快照 (Patch1)
        snapshotNpc: snapshotNpc,
        snapshotAll: snapshotAll,
        getLastSnapshot: getLastSnapshot,
        // 生命周期 (Patch2)
        logDecay: logDecay,
        logSoftCapHit: logSoftCapHit,
        logClamp: logClamp,
        getDecayLog: getDecayLog,
        getSoftCapStats: getSoftCapStats,
        getClampHits: getClampHits,
        // Event (Patch3)
        logEvent: logEvent,
        getEventLog: getEventLog,
        // Memory (Patch4)
        dumpMemory: dumpMemory,
        // AI状态机 (Patch5)
        logStateChange: logStateChange,
        getStateLog: getStateLog,
        // AI行为 (Phase3)
        logBehavior: logBehavior,
        getBehaviorLog: getBehaviorLog,
        // 报告
        report: report,
        inspectNpc: inspectNpc,
        onRoundTick: onRoundTick,
        resetAll: resetAll,
        // Phase2: 事件流追踪
        getEventFlow: getEventFlow,
        _onStatFlowEvent: _onStatFlowEvent,
        _initFlowListener: _initFlowListener
    };

    console.log('%c[DebugMonitor] 已加载 | window.DEBUG_MODE='+window.DEBUG_MODE+' | 调用 DebugMonitor.report() 查看', 'color:#888');
    // Phase2: 自动注册事件流监听
    if(typeof EventBus !== 'undefined'){
        _initFlowListener();
    }
})();
