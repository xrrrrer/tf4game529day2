// === js/events/engine.js — 事件选择引擎 ===
// 动态权重 + 条件过滤 + 概率池 + 稀有事件 + 冷却管理

var EventEngine = (function(){
    'use strict';

    // ---- 配置 ----
    var CONFIG = {
        RARITY_WEIGHT_BONUS: {
            'common':    0,
            'uncommon':  15,
            'rare':      35,
            'legendary': 70
        },
        RARITY_MAX_PER_POOL: {
            'common':    99,
            'uncommon':  3,
            'rare':      1,
            'legendary': 1
        },
        DEFAULT_POOL_SIZE: 6,
        PHASE_WEIGHT_BONUS: 20,    // 阶段匹配事件额外权重
        CHAIN_WEIGHT_BONUS: 40,    // 事件链下一环节额外权重
        CRISIS_BASE_WEIGHT: 10,    // 危机事件基础权重
        CP_BASE_WEIGHT: 15         // CP事件基础权重
    };

    // ---- 上下文构建 ----
    function _buildContext(trackType){
        if(typeof gameState === 'undefined') return {};
        var phase = (typeof TIMELINE_PHASES !== 'undefined') ? TIMELINE_PHASES[gameState.currentPhaseIndex] : null;
        return {
            trackType: trackType,
            phase: phase,
            phaseId: phase ? phase.id : 0,
            phaseName: phase ? phase.name : '',
            isSlowMotion: phase ? !!phase.slowMotion : false,
            roundCount: gameState.roundCount || 1,
            globalRisk: gameState.globalRisk || 0,
            globalHeat: gameState.globalHeat || 0,
            npcs: gameState.npcs || [],
            playerAttributes: gameState.playerAttributes || {},
            identityType: gameState.identityType || '',
            masterName: gameState.masterName || '',
            infiltrationCooldown: gameState.infiltrationCooldown || 0,
            trackConfig: gameState.trackConfig || null
        };
    }

    // ---- 核心选择算法 ----

    /**
     * 为一个 trackType 选择事件池
     * @param {string} trackType
     * @param {number} poolSize — 返回事件数量
     * @returns {Array} 选中的事件定义数组
     */
    function selectEvents(trackType, poolSize){
        poolSize = poolSize || CONFIG.DEFAULT_POOL_SIZE;
        var ctx = _buildContext(trackType);

        // Step 1: 获取所有候选事件
        var candidates = EventRegistry.getByTrack(trackType);
        // 也包含 'all' trackType 的事件
        var universal = EventRegistry.getByTrack('all');
        candidates = candidates.concat(universal);

        // Step 2: 条件过滤
        var filtered = [];
        candidates.forEach(function(evt){
            // 冷却检查
            if(EventRegistry.isOnCooldown(evt.id)) return;

            // 条件检查
            if(evt.condition && typeof evt.condition === 'function'){
                try {
                    if(!evt.condition(ctx)) return;
                } catch(e){
                    console.warn('[EventEngine] condition error:', evt.id, e);
                    return;
                }
            }

            // 阶段检查
            if(evt.phaseIds && evt.phaseIds.length > 0){
                if(evt.phaseIds.indexOf(ctx.phaseId) === -1) return;
            }

            // 稀有事件概率检查
            if(evt.rarity === 'legendary'){
                if(Math.random() > 0.05) return; // 5%概率出现
            } else if(evt.rarity === 'rare'){
                if(Math.random() > 0.15) return; // 15%
            }

            filtered.push(evt);
        });

        // Step 3: 计算动态权重
        var weighted = filtered.map(function(evt){
            var w = _calculateDynamicWeight(evt, ctx);
            return { event: evt, weight: w };
        });

        // Step 4: 按权重排序
        weighted.sort(function(a, b){ return b.weight - a.weight; });

        // Step 5: 按稀有度限制数量
        var rarityCounts = {};
        var selected = [];
        for(var i = 0; i < weighted.length && selected.length < poolSize; i++){
            var item = weighted[i];
            var rarity = item.event.rarity || 'common';
            var maxForRarity = CONFIG.RARITY_MAX_PER_POOL[rarity] || 99;
            rarityCounts[rarity] = (rarityCounts[rarity] || 0) + 1;
            if(rarityCounts[rarity] > maxForRarity) continue;
            selected.push(item.event);
        }

        // Step 6: 如果不足 poolSize，不补齐（让现有 generateOptionsForTrack 逻辑处理）

        return selected;
    }

    /**
     * 计算单个事件的动态权重
     */
    function _calculateDynamicWeight(evt, ctx){
        var w = 0;

        // 基础权重
        if(evt.weight && typeof evt.weight === 'function'){
            try {
                w = evt.weight(ctx);
            } catch(e){
                w = 50;
            }
        } else if(typeof evt.weight === 'number'){
            w = evt.weight;
        } else {
            w = 50; // 默认
        }

        // 稀有度加成
        w += CONFIG.RARITY_WEIGHT_BONUS[evt.rarity || 'common'] || 0;

        // 阶段匹配加成
        if(evt.phaseIds && evt.phaseIds.indexOf(ctx.phaseId) !== -1){
            w += CONFIG.PHASE_WEIGHT_BONUS;
        }

        // 事件链加成
        if(evt.chainId){
            w += CONFIG.CHAIN_WEIGHT_BONUS * 0.5;
        }

        // 世界状态调制
        if(ctx.globalRisk > 60 && (evt.tags || []).indexOf('crisis') !== -1){
            w += 25; // 高风险时危机事件权重增加
        }
        if(ctx.globalHeat > 60 && (evt.tags || []).indexOf('cp') !== -1){
            w += 20; // 高热度时 CP 事件权重增加
        }
        if(ctx.isSlowMotion && (evt.tags || []).indexOf('intense') !== -1){
            w += 15; // 慢放阶段强化事件权重增加
        }

        return Math.max(0, w);
    }

    /**
     * 构建 options 数组（兼容 generateOptionsForTrack 的返回格式）
     */
    function buildOptions(selectedEvents, ctx){
        ctx = ctx || _buildContext((typeof gameState !== 'undefined') ? gameState.identityType : '');
        var options = [];

        selectedEvents.forEach(function(evt){
            if(!evt.execute || typeof evt.execute !== 'function') return;

            var npcs = ctx.npcs || [];
            var pool = (ctx.trackType === '现役练习生') ? npcs.filter(function(n){ return !n.isMaster; }) : npcs;
            var shuffled = pool.slice().sort(function(){ return Math.random() - 0.5; });

            try {
                var result = evt.execute(ctx, shuffled);
                if(!result) return;

                // result 可以是单个 option 或数组
                var items = Array.isArray(result) ? result : [result];
                items.forEach(function(opt){
                    if(!opt) return;
                    options.push({
                        text: opt.text || evt.title,
                        npcId: opt.npcId || (shuffled[0] ? shuffled[0].id : 1),
                        changes: opt.changes || {},
                        pChanges: opt.pChanges || {},
                        riskMod: opt.riskMod || 0,
                        heatMod: opt.heatMod || 0,
                        style: opt.style || 'neutral',
                        label: opt.label || (evt.label || '行动'),
                        isInfiltration: opt.isInfiltration || false,
                        _eventId: evt.id
                    });
                });

                // 设置冷却
                if(evt.cooldown && evt.cooldown > 0){
                    EventRegistry.setCooldown(evt.id, evt.cooldown);
                }
            } catch(e){
                console.warn('[EventEngine] execute error:', evt.id, e);
            }
        });

        return options;
    }

    /**
     * 主入口：替换 generateOptionsForTrack
     * @returns {Array} 与 generateOptionsForTrack 相同格式的 options 数组
     */
    function generateOptions(trackType){
        trackType = trackType || (typeof gameState !== 'undefined' ? gameState.identityType : '');
        if(!trackType) return [];

        var ctx = _buildContext(trackType);

        // 选择事件
        var selectedEvents = selectEvents(trackType, 10);

        // 构建 options
        var options = buildOptions(selectedEvents, ctx);

        return options;
    }

    // ---- 工具 API ----

    /** 获取某 trackType 的所有候选事件（调试用） */
    function getCandidates(trackType){
        return selectEvents(trackType, 99);
    }

    /** 强制执行特定事件 */
    function forceEvent(eventId, trackType){
        var evt = EventRegistry.get(eventId);
        if(!evt) return null;
        var ctx = _buildContext(trackType);
        var npcs = ctx.npcs || [];
        var shuffled = npcs.slice().sort(function(){ return Math.random() - 0.5; });
        try {
            var result = evt.execute(ctx, shuffled);
            return result;
        } catch(e){
            console.error('[EventEngine] forceEvent error:', e);
            return null;
        }
    }

    /** 推进冷却（每回合调用） */
    function tick(){
        EventRegistry.tickCooldowns();
    }

    return {
        generateOptions: generateOptions,
        selectEvents: selectEvents,
        buildOptions: buildOptions,
        getCandidates: getCandidates,
        forceEvent: forceEvent,
        tick: tick,
        CONFIG: CONFIG,
        _buildContext: _buildContext
    };
})();
