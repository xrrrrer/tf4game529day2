// === js/state-manager.js — 统一状态管理层 ===
// GameStateManager (GSM): mutation/commit/transaction/rollback/hooks
// 设计原则：不破坏现有代码，渐进式迁移，Proxy 拦截 + 显式 commit 双通道

const GSM = (function(){
    'use strict';

    // ============ 内部状态 ============
    var _subscribers = {};          // event → [callback]
    var _transaction = null;        // 当前活跃事务 { snapshots: Map, mutations: [] }
    var _mutationLog = [];          // 最近 N 条 mutation 记录（debug 用）
    var _maxLogSize = 200;
    var _muted = false;             // 静默模式（批量初始化时不触发 hooks）
    var _uidCounter = 0;
    var _pendingUIUpdate = false;
    var _uiUpdateScheduled = false;

    // ============ 工具函数 ============
    function _uid(){ return ++_uidCounter; }

    function _deepClone(obj){
        if(obj === null || typeof obj !== 'object') return obj;
        if(obj instanceof Date) return new Date(obj);
        if(Array.isArray(obj)) return obj.map(_deepClone);
        var clone = {};
        for(var k in obj){
            if(Object.prototype.hasOwnProperty.call(obj, k)){
                clone[k] = _deepClone(obj[k]);
            }
        }
        return clone;
    }

    /** 浅快照：只记录顶层属性值（用于 rollback） */
    function _shallowSnapshot(target, keys){
        var snap = {};
        keys.forEach(function(k){
            if(typeof target[k] === 'object' && target[k] !== null){
                snap[k] = _deepClone(target[k]);
            } else {
                snap[k] = target[k];
            }
        });
        return snap;
    }

    function _logMutation(name, payload, source){
        _mutationLog.push({
            id: _uid(),
            name: name,
            payload: _deepClone(payload),
            source: source || 'unknown',
            time: Date.now(),
            round: (typeof gameState !== 'undefined' && gameState.roundCount) || 0
        });
        if(_mutationLog.length > _maxLogSize) _mutationLog.shift();
    }

    // ============ 事件系统 ============
    function _emit(event, data){
        if(_muted) return;
        var list = _subscribers[event];
        if(!list || list.length === 0) return;
        // 防御性拷贝，防止回调中修改订阅列表
        var copy = list.slice();
        copy.forEach(function(cb){
            try { cb(data); } catch(e){ console.warn('[GSM] hook error:', event, e); }
        });
        // 通配符事件
        var wildList = _subscribers['*'];
        if(wildList){
            wildList.slice().forEach(function(cb){
                try { cb(event, data); } catch(e){ console.warn('[GSM] wildcard hook error:', e); }
            });
        }
    }

    /** 调度 UI 更新（防抖） */
    function _scheduleUIUpdate(){
        if(_pendingUIUpdate && !_uiUpdateScheduled){
            _uiUpdateScheduled = true;
            requestAnimationFrame(function(){
                _uiUpdateScheduled = false;
                if(_pendingUIUpdate){
                    _pendingUIUpdate = false;
                    _emit('ui:update', {});
                }
            });
        }
    }

    // ============ PUBLIC API ============

    /**
     * 订阅状态变化事件
     * @param {string} event - 事件名，支持通配符 '*'
     *   'npc:friend:changed'  - NPC 好感变化
     *   'npc:love:changed'    - NPC 恋爱值变化
     *   'npc:vinegar:changed' - NPC 醋意变化
     *   'npc:status:changed'  - NPC 状态变化
     *   'world:risk:changed'  - 全局风险变化
     *   'world:heat:changed'  - 全局热度变化
     *   'player:attr:changed' - 玩家属性变化
     *   'round:advanced'      - 回合推进
     *   'ui:update'           - 建议 UI 刷新
     *   'state:reset'         - 状态完全重置
     *   '*'                   - 所有事件
     * @param {function} callback
     * @returns {function} 取消订阅函数
     */
    function on(event, callback){
        if(!_subscribers[event]) _subscribers[event] = [];
        _subscribers[event].push(callback);
        return function off(){
            var idx = _subscribers[event].indexOf(callback);
            if(idx !== -1) _subscribers[event].splice(idx, 1);
        };
    }

    /** 取消所有订阅 */
    function offAll(event){
        if(event){
            delete _subscribers[event];
        } else {
            _subscribers = {};
        }
    }

    /**
     * 核心 API：提交一个 mutation
     * @param {string} name - mutation 名称，如 'npc:setFriend'
     * @param {object} payload - { npcId, oldValue, newValue, delta, ... }
     * @param {string} source - 调用来源标识
     */
    function commit(name, payload, source){
        source = source || 'unknown';

        // 如果在事务中，记录但不立即 emit
        if(_transaction !== null){
            _transaction.mutations.push({name: name, payload: payload, source: source});
            return;
        }

        _logMutation(name, payload, source);
        _emit(name, payload);
        _pendingUIUpdate = true;
        _scheduleUIUpdate();
    }

    // ============ 便捷 mutation API ============

    /** 修改 NPC 属性（安全、可追踪） */
    function setNpcProp(npcId, prop, newValue, oldValue, source){
        commit('npc:' + prop + ':changed', {
            npcId: npcId,
            prop: prop,
            oldValue: oldValue,
            newValue: newValue,
            delta: (typeof oldValue === 'number' && typeof newValue === 'number') ? newValue - oldValue : null
        }, source);
    }

    /** 修改世界全局属性 */
    function setWorldProp(prop, newValue, oldValue, source){
        commit('world:' + prop + ':changed', {
            prop: prop,
            oldValue: oldValue,
            newValue: newValue,
            delta: (typeof oldValue === 'number' && typeof newValue === 'number') ? newValue - oldValue : null
        }, source);
    }

    /** 修改玩家属性 */
    function setPlayerAttr(attr, newValue, oldValue, source){
        commit('player:attr:changed', {
            attr: attr,
            oldValue: oldValue,
            newValue: newValue,
            delta: (typeof oldValue === 'number' && typeof newValue === 'number') ? newValue - oldValue : null
        }, source);
    }

    /** 回合推进 */
    function advanceRound(roundNum, source){
        commit('round:advanced', {
            round: roundNum,
            date: (typeof gameState !== 'undefined' && gameState.date) ? gameState.date.toLocaleDateString('zh-CN') : ''
        }, source);
    }

    /** 状态重置 */
    function reset(source){
        commit('state:reset', {}, source);
    }

    // ============ 事务系统 ============

    /**
     * 开始事务 — 所有 mutation 暂存，不触发 hooks
     * @param {string} label - 事务标签（debug 用）
     */
    function beginTransaction(label){
        if(_transaction !== null){
            console.warn('[GSM] 嵌套事务：自动合并到父事务');
            return;
        }
        _transaction = {
            id: _uid(),
            label: label || 'txn',
            snapshots: {},
            mutations: [],
            startedAt: Date.now()
        };
    }

    /**
     * 提交事务 — 写入 mutation log 并触发 hooks
     */
    function commitTransaction(){
        if(_transaction === null){
            console.warn('[GSM] commitTransaction: 无活跃事务');
            return;
        }
        var txn = _transaction;
        _transaction = null;

        // 批量写入 log
        txn.mutations.forEach(function(m){
            _logMutation(m.name, m.payload, m.source);
        });

        // 分组去重后 emit
        var emitted = {};
        txn.mutations.forEach(function(m){
            var key = m.name + '|' + JSON.stringify(m.payload);
            if(!emitted[key]){
                emitted[key] = true;
                _emit(m.name, m.payload);
            }
        });

        _pendingUIUpdate = true;
        _scheduleUIUpdate();
    }

    /**
     * 回滚事务 — 恢复快照
     * @param {object} snapshots - { 'npc.3.friend': 40, 'world.globalRisk': 12, ... }
     */
    function rollbackTransaction(snapshots){
        if(_transaction === null){
            console.warn('[GSM] rollbackTransaction: 无活跃事务');
            return;
        }
        var txn = _transaction;
        _transaction = null;

        if(snapshots){
            var keys = Object.keys(snapshots);
            keys.forEach(function(key){
                // key 格式: "npc.{id}.{prop}" 或 "world.{prop}" 或 "player.{prop}"
                var parts = key.split('.');
                if(parts[0] === 'npc' && gameState && gameState.npcs){
                    var npc = gameState.npcs.find(function(n){ return n.id === parseInt(parts[1]); });
                    if(npc){ npc[parts[2]] = snapshots[key]; }
                } else if(parts[0] === 'world' && gameState){
                    gameState[parts[1]] = snapshots[key];
                } else if(parts[0] === 'player' && gameState){
                    gameState.playerAttributes[parts[1]] = snapshots[key];
                }
            });
        }

        _emit('transaction:rolledBack', { id: txn.id, label: txn.label, mutationsDiscarded: txn.mutations.length });
    }

    // ============ 快照系统 ============

    /** 创建完整状态快照（使用安全序列化，正确处理 Date） */
    function snapshot(){
        if(typeof gameState === 'undefined') return null;
        if (typeof safeStringify === 'function' && typeof safeParse === 'function') {
            return safeParse(safeStringify(gameState));
        }
        // fallback: 手动处理 Date
        return JSON.parse(JSON.stringify(gameState, function(key, value) {
            if (this[key] instanceof Date) return { __date__: this[key].toISOString() };
            return value;
        }), function(key, value) {
            if (value && value.__date__) return new Date(value.__date__);
            return value;
        });
    }

    /** 计算两个快照之间的差异 */
    function diff(snapA, snapB){
        if(!snapA || !snapB) return [];
        var diffs = [];
        var keys = ['globalRisk','globalHeat','roundCount','currentPhaseIndex','gameEnded'];
        keys.forEach(function(k){
            if(snapA[k] !== snapB[k]){
                diffs.push({key: k, from: snapA[k], to: snapB[k]});
            }
        });
        if(snapA.npcs && snapB.npcs){
            for(var i = 0; i < Math.min(snapA.npcs.length, snapB.npcs.length); i++){
                var a = snapA.npcs[i], b = snapB.npcs[i];
                ['friend','love','vinegar','status','popularity'].forEach(function(p){
                    if(a[p] !== b[p]){
                        diffs.push({key: 'npc.' + a.name + '.' + p, from: a[p], to: b[p]});
                    }
                });
            }
        }
        return diffs;
    }

    // ============ NPC Proxy 包装 ============
    // 为所有 NPC 对象创建 Proxy，自动追踪属性变更

    var _npcProxies = new WeakMap();

    function _createNpcProxy(npc){
        if(_npcProxies.has(npc)) return _npcProxies.get(npc);

        var trackedProps = ['friend','love','vinegar','status','popularity','voice','dance','rap','expr'];
        var proxy = new Proxy(npc, {
            set: function(target, prop, value){
                var oldValue = target[prop];
                target[prop] = value;
                if(trackedProps.indexOf(prop) !== -1 && oldValue !== value){
                    GSM.setNpcProp(target.id, prop, value, oldValue, 'proxy');
                }
                return true;
            }
        });
        _npcProxies.set(npc, proxy);
        return proxy;
    }

    /** 为 gameState.npcs 数组中的所有 NPC 启用 Proxy 追踪 */
    function enableNpcTracking(){
        if(!gameState || !gameState.npcs) return;
        gameState.npcs.forEach(function(npc, idx){
            var proxy = _createNpcProxy(npc);
            if(gameState.npcs[idx] !== proxy){
                gameState.npcs[idx] = proxy;
            }
        });
    }

    // ============ 兼容层：包装 rebridgeGameState ============
    // 拦截 gameState 顶层属性的 setter，触发 world:*:changed 事件

    var _originalRebridge = null;

    function installGlobalProxy(){
        if(typeof gameState === 'undefined') return;
        if(typeof rebridgeGameState !== 'function') return;

        // 保存原始 rebridgeGameState
        if(!_originalRebridge){
            _originalRebridge = rebridgeGameState;
        }

        // 在 rebridge 之后包装 world 层级 setter
        var worldProps = ['globalRisk','globalHeat','roundCount','currentPhaseIndex',
            'phaseJustChanged','gameEnded','date','infiltrationCooldown'];
        var playerProps = ['masterName','identityType','fansiteTargetType'];

        worldProps.forEach(function(prop){
            _wrapSetter('world', prop);
        });
        playerProps.forEach(function(prop){
            _wrapSetter('player', prop);
        });
    }

    function _wrapSetter(category, prop){
        try {
            var desc = Object.getOwnPropertyDescriptor(gameState, prop);
            if(!desc || !desc.set) return; // rebridge 可能还没执行

            var originalSet = desc.set;
            Object.defineProperty(gameState, prop, {
                get: desc.get,
                set: function(v){
                    var oldVal = desc.get.call(gameState);
                    originalSet.call(gameState, v);
                    if(oldVal !== v){
                        commit(category + ':' + prop + ':changed', {
                            prop: prop,
                            oldValue: oldVal,
                            newValue: v
                        }, 'globalProxy');
                        if(prop === 'roundCount'){
                            advanceRound(v, 'globalProxy');
                        }
                        _pendingUIUpdate = true;
                        _scheduleUIUpdate();
                    }
                },
                enumerable: true,
                configurable: true
            });
        } catch(e){
            // rebridge not yet called, silently skip
        }
    }

    // ============ Debug / 工具 ============

    /** 获取最近 N 条 mutation */
    function getRecentMutations(n){
        n = n || 20;
        return _mutationLog.slice(-n);
    }

    /** 获取 mutation 统计 */
    function getMutationStats(){
        var stats = {};
        _mutationLog.forEach(function(m){
            var key = m.name;
            stats[key] = (stats[key] || 0) + 1;
        });
        return stats;
    }

    /** 静默模式（批量初始化用） */
    function mute(){ _muted = true; }
    function unmute(){ _muted = false; }

    /** 是否在事务中 */
    function inTransaction(){ return _transaction !== null; }

    // ============ 导出 ============
    return {
        // 核心
        commit: commit,
        on: on,
        offAll: offAll,

        // 便捷 API
        setNpcProp: setNpcProp,
        setWorldProp: setWorldProp,
        setPlayerAttr: setPlayerAttr,
        advanceRound: advanceRound,
        reset: reset,

        // 事务
        beginTransaction: beginTransaction,
        commitTransaction: commitTransaction,
        rollbackTransaction: rollbackTransaction,
        inTransaction: inTransaction,

        // 快照
        snapshot: snapshot,
        diff: diff,

        // NPC Proxy
        enableNpcTracking: enableNpcTracking,

        // 全局 Proxy 兼容层
        installGlobalProxy: installGlobalProxy,

        // Debug
        getRecentMutations: getRecentMutations,
        getMutationStats: getMutationStats,
        mute: mute,
        unmute: unmute,

        // 内部暴露（仅供迁移用）
        _logMutation: _logMutation,
        _emit: _emit
    };
})();
