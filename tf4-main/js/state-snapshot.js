// === js/state-snapshot.js — 状态快照工具 ===
// Phase 4 新增，提供游戏状态快照/恢复/差异对比

var StateSnapshot = (function(){
    'use strict';

    /** 深度克隆 gameState（使用安全序列化，正确处理 Date） */
    function take(){
        try {
            // 优先使用 save-manager 的安全函数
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
        } catch(e){
            console.warn('[StateSnapshot] take failed:', e);
            return null;
        }
    }

    /** 从快照恢复（优先使用 safeReplaceGameState，否则回退） */
    function restore(snapshot){
        if(!snapshot) return false;
        try {
            // 优先使用安全替换（保留 getter/proxy/reactivity）
            if (typeof safeReplaceGameState === 'function') {
                return safeReplaceGameState(snapshot);
            }
            // fallback: 手动处理 Date
            var flat = JSON.parse(JSON.stringify(snapshot, function(key, value) {
                if (this[key] instanceof Date) return { __date__: this[key].toISOString() };
                return value;
            }), function(key, value) {
                if (value && value.__date__) return new Date(value.__date__);
                return value;
            });
            if (flat.date && typeof flat.date === 'string') flat.date = new Date(flat.date);
            Object.assign(gameState, flat);
            if (typeof rebridgeGameState === 'function') rebridgeGameState();
            if (typeof updateUI === 'function') updateUI();
            return true;
        } catch(e){
            console.warn('[StateSnapshot] restore failed:', e);
            return false;
        }
    }

    /** 快速对比两个快照的关键字段差异 */
    function diff(snapA, snapB){
        if(!snapA || !snapB) return [];
        const diffs = [];
        const keys = ['globalRisk','globalHeat','roundCount','currentPhaseIndex','gameEnded'];
        keys.forEach(function(k){
            if(snapA[k] !== snapB[k]){
                diffs.push({key: k, from: snapA[k], to: snapB[k]});
            }
        });
        return diffs;
    }

    /** 获取当前状态的摘要（不创建完整快照，更轻量） */
    function summary(){
        return {
            round: gameState.roundCount,
            phase: gameState.currentPhaseIndex,
            risk: gameState.globalRisk,
            heat: gameState.globalHeat,
            date: gameState.date.toLocaleDateString('zh-CN'),
            npcCount: (gameState.npcs || []).length,
            identity: gameState.identityType || '(未开始)',
            masterName: gameState.masterName || '(未设定)'
        };
    }

    return { take, restore, diff, summary };
})();
