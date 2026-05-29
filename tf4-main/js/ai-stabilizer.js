// === js/ai-stabilizer.js — AI行为生态稳定化 v1.0 ===
// Phase 5: 数值防崩坏 / 行为去重 / 概率权重 / 人格化 / 分析器
// 加载顺序: 在 ai-behavior-system.js 之后

var AIStabilizer = (function(){
    'use strict';

    // ============================================================
    // Part 1: BehaviorAnalytics — 行为频率分析器
    // ============================================================

    var BehaviorAnalytics = (function(){
        var _behaviorHits = {};    // behaviorId → count
        var _npcBehaviorHits = {}; // npcId → { behaviorId → count }
        var _roundRecords = [];    // [{round, behaviors:[]}]
        var _chainPairs = {};      // "A→B" → count
        var _lastBehavior = {};    // npcId → lastBehaviorId
        var _maxRoundRecords = 50;

        /** 记录一次行为执行 */
        function record(npcId, npcName, behaviorId, round){
            // 总命中
            _behaviorHits[behaviorId] = (_behaviorHits[behaviorId] || 0) + 1;
            // NPC维度
            if(!_npcBehaviorHits[npcId]) _npcBehaviorHits[npcId] = {};
            _npcBehaviorHits[npcId][behaviorId] = (_npcBehaviorHits[npcId][behaviorId] || 0) + 1;
            // 行为链
            if(_lastBehavior[npcId]){
                var pairKey = _lastBehavior[npcId] + '\u2192' + behaviorId;
                _chainPairs[pairKey] = (_chainPairs[pairKey] || 0) + 1;
            }
            _lastBehavior[npcId] = behaviorId;
            // 回合记录
            var lastRec = _roundRecords.length > 0 ? _roundRecords[_roundRecords.length-1] : null;
            if(!lastRec || lastRec.round !== round){
                lastRec = { round: round, behaviors: [] };
                _roundRecords.push(lastRec);
                if(_roundRecords.length > _maxRoundRecords) _roundRecords.shift();
            }
            lastRec.behaviors.push({ npcId: npcId, npcName: npcName, behaviorId: behaviorId });
        }

        /** 行为触发排行榜 */
        function getBehaviorRanking(){
            var list = [];
            for(var k in _behaviorHits){ list.push({ id: k, count: _behaviorHits[k] }); }
            list.sort(function(a,b){ return b.count - a.count; });
            return list;
        }

        /** NPC行为画像 */
        function getNpcProfile(npcId){
            var hits = _npcBehaviorHits[npcId] || {};
            var total = 0;
            for(var k in hits){ total += hits[k]; }
            var profile = [];
            for(var k in hits){
                profile.push({ behaviorId: k, count: hits[k], ratio: total > 0 ? Math.round(hits[k]/total*100) : 0 });
            }
            profile.sort(function(a,b){ return b.count - a.count; });
            return { npcId: npcId, total: total, profile: profile };
        }

        /** 行为链分析 */
        function getChainAnalysis(topN){
            topN = topN || 10;
            var list = [];
            for(var k in _chainPairs){ list.push({ chain: k, count: _chainPairs[k] }); }
            list.sort(function(a,b){ return b.count - a.count; });
            return list.slice(0, topN);
        }

        /** 检测高频循环 */
        function detectCycles(){
            var cycles = [];
            var pairs = _chainPairs;
            for(var k in pairs){
                var parts = k.split('\u2192');
                if(parts.length === 2){
                    var reverseKey = parts[1] + '\u2192' + parts[0];
                    if(pairs[reverseKey] && pairs[reverseKey] > 0){
                        cycles.push({
                            chain: k,
                            forward: pairs[k],
                            backward: pairs[reverseKey],
                            totalHits: pairs[k] + pairs[reverseKey]
                        });
                    }
                }
            }
            cycles.sort(function(a,b){ return b.totalHits - a.totalHits; });
            return cycles;
        }

        /** 回合统计 */
        function getRoundStats(){
            if(_roundRecords.length === 0) return { avgPerRound: 0, maxPerRound: 0, totalRounds: 0 };
            var total = 0, max = 0;
            for(var i = 0; i < _roundRecords.length; i++){
                var c = _roundRecords[i].behaviors.length;
                total += c;
                if(c > max) max = c;
            }
            return {
                avgPerRound: Math.round(total / _roundRecords.length * 10) / 10,
                maxPerRound: max,
                totalRounds: _roundRecords.length,
                totalBehaviors: total
            };
        }

        /** 完整报告 */
        function report(){
            console.group('%c\u{1F4CA} AIBehavior Analytics Report', 'color:#a78bfa;font-size:14px');
            console.log('%c\u2501\u2501\u2501 行为触发排行榜','color:#c4b5fd');
            console.table(getBehaviorRanking());
            console.log('%c\u2501\u2501\u2501 高频行为链 (Top10)','color:#c4b5fd');
            console.table(getChainAnalysis(10));
            console.log('%c\u2501\u2501\u2501 潜在循环检测','color:#fca5a5');
            var cyc = detectCycles();
            if(cyc.length > 0){
                console.table(cyc.slice(0,5));
                console.warn('\u26a0\ufe0f 检测到 ' + cyc.length + ' 个行为循环对，可能导致数值震荡');
            } else {
                console.log('\u2705 未检测到高频循环');
            }
            console.log('%c\u2501\u2501\u2501 回合统计','color:#c4b5fd');
            console.table([getRoundStats()]);
            console.groupEnd();
            return {
                ranking: getBehaviorRanking(),
                chains: getChainAnalysis(10),
                cycles: detectCycles(),
                stats: getRoundStats()
            };
        }

        function resetAll(){
            _behaviorHits = {};
            _npcBehaviorHits = {};
            _roundRecords = [];
            _chainPairs = {};
            _lastBehavior = {};
        }

        // 暴露
        return {
            record: record,
            getBehaviorRanking: getBehaviorRanking,
            getNpcProfile: getNpcProfile,
            getChainAnalysis: getChainAnalysis,
            detectCycles: detectCycles,
            getRoundStats: getRoundStats,
            report: report,
            resetAll: resetAll,
            _behaviorHits: _behaviorHits,
            _chainPairs: _chainPairs
        };
    })();

    // ============================================================
    // Part 2: 行为去重 & Part 3: 行为权重系统
    // ============================================================

    var _recentBehaviorCache = {};  // npcId → [behaviorId, ...] (最近N个)
    var _recentNarrativeCache = []; // 最近生成的narrative文本
    var _maxRecentBehaviors = 10;   // 每个NPC记住最近10个行为
    var _maxRecentNarratives = 30;
    var _behaviorWeightDecay = {};  // npcId:behaviorId → decay count (降权次数)

    /** 记录行为到最近缓存 */
    function _pushRecentBehavior(npcId, behaviorId){
        if(!_recentBehaviorCache[npcId]) _recentBehaviorCache[npcId] = [];
        var arr = _recentBehaviorCache[npcId];
        arr.push(behaviorId);
        if(arr.length > _maxRecentBehaviors) arr.shift();
    }

    /** 检查同NPC最近N个行为中是否出现过同一行为 */
    function _isRecentDuplicate(npcId, behaviorId, lookback){
        lookback = lookback || 3;
        var arr = _recentBehaviorCache[npcId];
        if(!arr) return false;
        var start = Math.max(0, arr.length - lookback);
        for(var i = arr.length - 1; i >= start; i--){
            if(arr[i] === behaviorId) return true;
        }
        return false;
    }

    /** narrative去重检查 */
    function _isNarrativeDuplicate(text){
        // 检查最近narrative中是否已有相似文本
        for(var i = _recentNarrativeCache.length - 1; i >= 0; i--){
            if(_recentNarrativeCache[i] === text) return true;
        }
        _recentNarrativeCache.push(text);
        if(_recentNarrativeCache.length > _maxRecentNarratives) _recentNarrativeCache.shift();
        return false;
    }

    /** 连续命中降权 */
    function decayBehaviorWeight(npcId, behaviorId){
        var key = npcId + ':' + behaviorId;
        _behaviorWeightDecay[key] = (_behaviorWeightDecay[key] || 0) + 1;
        return _behaviorWeightDecay[key];
    }

    /** 获取降权系数（0~1，越小越被抑制） */
    function _getDecayFactor(npcId, behaviorId){
        var key = npcId + ':' + behaviorId;
        var decay = _behaviorWeightDecay[key] || 0;
        // 每次降权50%，最低降至0.125
        return Math.pow(0.5, decay);
    }

    // ============================================================
    // Part 4: NPC人格系统 & Part 5: 软限制
    // ============================================================

    /** 确保NPC拥有人格参数（10个维度） — 含类型检查 */ 
    function ensurePersonality(npc){

        if(
            !npc ||
            typeof npc !== 'object' ||
            Array.isArray(npc)
        ){
            console.warn(
                '[AIStabilizer] 跳过非法NPC:',
                npc
            );
            return false;
        }

        if(typeof npc.personality !== 'object'){
            npc.personality = {};
        }

        var defaults = {
            introvert: 30,
            aggressive: 30,
            dependent: 30,
            jealous: 30,
            ambitious: 30,
            empathy: 30,
            paranoid: 30,
            dominant: 30,
            emotional: 30,
            loyal: 30
        };

        var keys = Object.keys(defaults);
        for(var i = 0; i < keys.length; i++){
            var key = keys[i];
            if(typeof npc.personality[key] !== 'number'){
                npc.personality[key] = defaults[key];
            }
        }

        return true;
    }

    /** 人格对行为权重的修正映射 */
    var PERSONALITY_MODIFIERS = {
        // 感情类
        high_love_approach:   { dependent: 0.5, introvert: -0.3, empathy: 0.4, loyal: 0.3 },
        secret_crush:         { introvert: 0.4, jealous: 0.3, aggressive: -0.2, emotional: 0.3 },
        avoid_eye_contact:    { introvert: 0.5, jealous: 0.4, aggressive: -0.3, emotional: 0.2 },
        jealous_outburst:     { aggressive: 0.6, jealous: 0.5, introvert: -0.4, emotional: 0.4, paranoid: 0.3 },
        silent_observe:       { introvert: 0.6, dependent: 0.3, aggressive: -0.5, paranoid: 0.2 },
        // 压力类
        cold_war:             { aggressive: 0.5, introvert: 0.3, dependent: -0.2, paranoid: 0.2 },
        // 团队类
        support_teammate:     { dependent: 0.4, ambitious: 0.3, introvert: -0.3, aggressive: -0.2, empathy: 0.5, loyal: 0.4 },
        practice_together:    { ambitious: 0.5, dependent: 0.3, introvert: -0.3, loyal: 0.3 },
        compete_for_center:   { ambitious: 0.7, aggressive: 0.5, dependent: -0.3, dominant: 0.5, paranoid: 0.2 },
        // 心理类
        withdraw_social:      { introvert: 0.7, dependent: -0.3, aggressive: -0.2, paranoid: 0.3 },
        overtrain:            { ambitious: 0.6, introvert: 0.3, dependent: -0.2, paranoid: 0.2 },
        // Phase 6: 新增10个行为
        protect_partner:      { loyal: 0.7, aggressive: 0.3, empathy: 0.4, jealous: 0.2 },
        fake_distance:        { introvert: 0.4, emotional: 0.5, jealous: 0.3, paranoid: 0.2 },
        emotional_breakdown:  { emotional: 0.8, dependent: 0.3, introvert: 0.2, paranoid: 0.3 },
        late_night_chat:      { empathy: 0.6, dependent: 0.4, introvert: 0.2, emotional: 0.3 },
        lead_training:        { dominant: 0.6, ambitious: 0.5, aggressive: 0.3, loyal: 0.3 },
        hidden_competition:   { ambitious: 0.5, jealous: 0.4, paranoid: 0.3, dominant: 0.2 },
        group_support:        { empathy: 0.6, loyal: 0.5, dependent: 0.3, aggressive: -0.3 },
        manipulate_teammate:  { dominant: 0.7, paranoid: 0.4, aggressive: 0.3, empathy: -0.4 },
        silent_control:       { dominant: 0.6, introvert: 0.4, paranoid: 0.5, emotional: 0.2 },
        resource_monopoly:    { dominant: 0.7, ambitious: 0.5, aggressive: 0.4, empathy: -0.5, loyal: -0.3 }
    };

    /** 计算人格修正权重 */
    function getPersonalityWeight(npc, behaviorId){
        ensurePersonality(npc);
        var mods = PERSONALITY_MODIFIERS[behaviorId];
        if(!mods) return 0;
        var total = 0;
        for(var trait in mods){
            if(npc.personality[trait] !== undefined){
                total += (npc.personality[trait] / 50 - 0.5) * mods[trait] * 2;
            }
        }
        return Math.round(total * 10) / 10;
    }

    // ============================================================
    // Part 5 (cont'd): 软限制系统
    // ============================================================

    /** 对数值应用软限制 — 极端值时增长速度衰减 */
    function applySoftClamp(statName, currentValue, delta){
        var absV = Math.abs(currentValue);
        var absD = Math.abs(delta);
        var sign = delta > 0 ? 1 : -1;

        // stress > 80: 增长速度减半
        if(statName === 'stress' && currentValue > 80 && delta > 0){
            return delta * 0.5;
        }
        // love > 70: 更难继续上涨
        if(statName === 'love' && currentValue > 70 && delta > 0){
            var factor = Math.max(0.1, 1 - (currentValue - 70) / 30);
            return delta * factor;
        }
        // friend < 20: 下降趋缓（不至于崩到0）
        if(statName === 'friend' && currentValue < 20 && delta < 0){
            return delta * (currentValue / 20);
        }
        // vinegar > 75: 增长大幅衰减
        if(statName === 'vinegar' && currentValue > 75 && delta > 0){
            return delta * Math.max(0.1, (100 - currentValue) / 25);
        }
        // confidence < 15: 下降趋缓
        if(statName === 'confidence' && currentValue < 15 && delta < 0){
            return delta * (currentValue / 15);
        }
        // trust < 10: 不能到负数
        if(statName === 'trust' && currentValue < 10 && delta < 0){
            return Math.max(delta, -currentValue);
        }

        return delta;
    }

    // ============================================================
    // Phase 7: 关系记忆影响力
    // ============================================================

    /**
     * 根据 NPC 的长期关系记忆，计算对指定行为的额外权重加成
     * 扫描所有已知目标的 memory 槽位，取最高影响值
     * @param npc
     * @param {string} behaviorId
     * @returns {number} 额外权重（0 表示无影响）
     */
    function calculateMemoryInfluence(npc, behaviorId){
        // 类型守卫
        if(!npc || typeof npc !== 'object' || Array.isArray(npc)) return 0;
        if(!behaviorId || typeof behaviorId !== 'string') return 0;
        if(!npc.memory || typeof npc.memory !== 'object' || Array.isArray(npc.memory)) return 0;
        if(!gameState || !gameState.npcs || gameState.npcs.length === 0) return 0;

        var bonus = 0;
        var mem = npc.memory;

        // 遍历所有候选目标
        for(var i = 0; i < gameState.npcs.length; i++){
            var target = gameState.npcs[i];
            if(!target || typeof target !== 'object' || Array.isArray(target)) continue;
            if(Number(target.id) === Number(npc.id)) continue;
            var tid = String(target.id);

            // --- crush > 8: 暗恋倾向 ---
            var crushSlot = (mem.crush && typeof mem.crush === 'object' && !Array.isArray(mem.crush)) ? mem.crush : null;
            if(crushSlot){
                var crushVal = crushSlot[tid];
                if(typeof crushVal === 'number' && !isNaN(crushVal) && crushVal > 8){
                    switch(behaviorId){
                        case 'late_night_chat':     bonus += 8; break;
                        case 'protect_partner':     bonus += 5; break;
                        case 'jealous_outburst':    bonus += 6; break;
                    }
                }
            }

            // --- rivals > 6: 竞争关系 ---
            var rivalsSlot = (mem.rivals && typeof mem.rivals === 'object' && !Array.isArray(mem.rivals)) ? mem.rivals : null;
            if(rivalsSlot){
                var rivalsVal = rivalsSlot[tid];
                if(typeof rivalsVal === 'number' && !isNaN(rivalsVal) && rivalsVal > 6){
                    switch(behaviorId){
                        case 'hidden_competition':  bonus += 8; break;
                        case 'fake_distance':       bonus += 5; break;
                    }
                }
            }

            // --- trusts > 10: 深度信任 ---
            var trustsSlot = (mem.trusts && typeof mem.trusts === 'object' && !Array.isArray(mem.trusts)) ? mem.trusts : null;
            if(trustsSlot){
                var trustsVal = trustsSlot[tid];
                if(typeof trustsVal === 'number' && !isNaN(trustsVal) && trustsVal > 10){
                    switch(behaviorId){
                        case 'group_support':       bonus += 6; break;
                        case 'protect_partner':     bonus += 4; break;
                    }
                }
            }

            // --- hates > 8: 强烈敌意 ---
            var hatesSlot = (mem.hates && typeof mem.hates === 'object' && !Array.isArray(mem.hates)) ? mem.hates : null;
            if(hatesSlot){
                var hatesVal = hatesSlot[tid];
                if(typeof hatesVal === 'number' && !isNaN(hatesVal) && hatesVal > 8){
                    switch(behaviorId){
                        case 'manipulate_teammate': bonus += 7; break;
                        case 'jealous_outburst':    bonus += 5; break;
                    }
                }
            }
        }

        // NaN 防御
        if(isNaN(bonus)) bonus = 0;
        return bonus;
    }

    /**
     * Phase 8: 找到NPC最显著的关系目标
     * 扫描所有memory槽位，返回最强关系（按score绝对值排序）
     */
    function _findStrongestRelationship(npc){
        if(!npc || !npc.memory || typeof npc.memory !== 'object' || Array.isArray(npc.memory)) return null;
        if(!gameState || !gameState.npcs || gameState.npcs.length < 2) return null;

        var bestTarget = null;
        var bestAbsScore = 0;

        for(var i = 0; i < gameState.npcs.length; i++){
            var target = gameState.npcs[i];
            if(!target || typeof target !== 'object' || Array.isArray(target)) continue;
            if(Number(target.id) === Number(npc.id)) continue;

            // 快速检查: 是否有任何记忆关联
            var hasAny = false;
            var slots = ['trusts','hates','crush','rivals','protectedBy','betrayedBy','awkwardWith','secretBond'];
            for(var s = 0; s < slots.length; s++){
                var slot = npc.memory[slots[s]];
                if(slot && typeof slot === 'object' && !Array.isArray(slot)){
                    var val = slot[String(target.id)];
                    if(typeof val === 'number' && !isNaN(val) && val > 0){
                        hasAny = true;
                        break;
                    }
                }
            }
            if(!hasAny) continue;

            // 计算关系分
            try {
                if(typeof RelationshipEngine !== 'undefined'){
                    var rel = RelationshipEngine.getRelationshipScore(npc, target);
                    var absScore = Math.abs(rel.score);
                    if(absScore > bestAbsScore){
                        bestAbsScore = absScore;
                        bestTarget = target;
                    }
                }
            } catch(e){}
        }

        if(!bestTarget) return null;
        return { target: bestTarget, score: bestAbsScore };
    }

    // ============================================================
    // 核心: 行为权重计算（合并所有修正）
    // ============================================================

    /**
     * 计算行为触发权重
     * @param npc
     * @param behaviorDef
     * @returns {{ weight:number, canTrigger:boolean, reason:string }}
     */
    function calculateBehaviorWeight(npc, behaviorDef){
        if(!npc || !npc.stats || !behaviorDef) return { weight: 0, canTrigger: false, reason: '参数无效' };

        var npcId = npc.id;
        var behaviorId = behaviorDef.id;

        // === 去重检查 ===
        // 同NPC连续3回合不能同行为
        if(_isRecentDuplicate(npcId, behaviorId, 3)){
            return { weight: 0, canTrigger: false, reason: '连续3回合重复抑制' };
        }

        // === 基础权重 ===
        var baseWeight = 24;

        // === 数值修正 ===
        var stats = npc.stats;
        var extraWeight = 0;

        switch(behaviorId){
            case 'cold_war':
                extraWeight = (stats.stress - 65) * 0.3;          // stress越高越容易
                extraWeight -= (stats.trust - 50) * 0.15;         // trust高则降低
                break;
            case 'high_love_approach':
                extraWeight = (stats.love - 40) * 0.3;
                extraWeight += (stats.friend - 50) * 0.15;
                extraWeight -= stats.stress * 0.1;
                break;
            case 'secret_crush':
                extraWeight = (30 - Math.abs(stats.love - 32)) * 0.3;
                extraWeight -= stats.vinegar * 0.1;
                break;
            case 'avoid_eye_contact':
                extraWeight = (stats.vinegar - 40) * 0.3;
                extraWeight += (stats.love - 30) * 0.2;
                break;
            case 'jealous_outburst':
                extraWeight = (stats.vinegar - 60) * 0.5;         // 最强爆发驱动
                extraWeight -= stats.trust * 0.2;                  // trust高会抑制
                extraWeight += 6;                                   // BOOST: +25%
                break;
            case 'silent_observe':
                extraWeight = (stats.vinegar - 30) * 0.2;
                extraWeight += (stats.friend - 30) * 0.1;
                extraWeight -= stats.stress * 0.15;
                break;
            case 'support_teammate':
                extraWeight = (stats.confidence - 50) * 0.3;
                extraWeight += (stats.friend - 40) * 0.15;
                extraWeight -= stats.stress * 0.2;
                break;
            case 'practice_together':
                extraWeight = (stats.friend - 45) * 0.2;
                extraWeight -= (stats.stress - 55) * 0.25;
                break;
            case 'compete_for_center':
                extraWeight = (stats.confidence - 45) * 0.3;
                extraWeight += (stats.vinegar - 35) * 0.25;
                extraWeight += (stats.popularity - 30) * 0.1;
                break;
            case 'withdraw_social':
                extraWeight = (stats.stress - 55) * 0.4;
                extraWeight -= (stats.confidence - 40) * 0.3;
                break;
            case 'overtrain':
                extraWeight = (stats.stress - 50) * 0.3;
                extraWeight += (stats.confidence - 30) * 0.1;
                break;
            // Phase 6: 新增10个行为权重
            case 'protect_partner':
                extraWeight = (stats.friend - 50) * 0.3;
                extraWeight += (stats.vinegar - 20) * 0.2;
                extraWeight -= stats.stress * 0.15;
                break;
            case 'fake_distance':
                extraWeight = (stats.love - 35) * 0.3;
                extraWeight += (stats.vinegar - 30) * 0.25;
                extraWeight -= stats.stress * 0.1;
                extraWeight += 6;                                   // BOOST: +25%
                break;
            case 'emotional_breakdown':
                extraWeight = (stats.stress - 75) * 0.5;
                extraWeight -= (stats.confidence - 25) * 0.3;
                extraWeight -= stats.trust * 0.1;
                extraWeight += 6;                                   // BOOST: +25%
                break;
            case 'late_night_chat':
                extraWeight = (stats.friend - 45) * 0.2;
                extraWeight += (stats.stress - 55) * 0.15;
                if(stats.love > 30) extraWeight += 3;
                extraWeight += 6;                                   // BOOST: +25%
                break;
            case 'lead_training':
                extraWeight = (stats.confidence - 55) * 0.3;
                extraWeight -= (stats.stress - 45) * 0.2;
                extraWeight += (stats.friend - 35) * 0.1;
                break;
            case 'hidden_competition':
                extraWeight = (stats.vinegar - 25) * 0.2;
                extraWeight += (stats.popularity - 25) * 0.15;
                extraWeight += (stats.confidence - 40) * 0.1;
                extraWeight += 6;                                   // BOOST: +25%
                break;
            case 'group_support':
                extraWeight = (stats.confidence - 35) * 0.15;
                extraWeight -= stats.stress * 0.1;
                extraWeight += (stats.friend - 30) * 0.1;
                break;
            case 'manipulate_teammate':
                extraWeight = (stats.vinegar - 50) * 0.4;
                extraWeight -= stats.trust * 0.25;
                extraWeight += (stats.friend - 30) * 0.1;
                break;
            case 'silent_control':
                extraWeight = (stats.vinegar - 45) * 0.3;
                extraWeight -= stats.stress * 0.1;
                extraWeight += (stats.dependence - 30) * 0.1;
                break;
            case 'resource_monopoly':
                extraWeight = (stats.confidence - 50) * 0.35;
                extraWeight += (stats.popularity - 35) * 0.2;
                extraWeight += (stats.vinegar - 30) * 0.15;
                break;
        }

        var numericWeight = baseWeight + extraWeight;

        // === 记忆影响（Phase 7） ===
        var memoryBonus = calculateMemoryInfluence(npc, behaviorId);
        numericWeight += memoryBonus;

        // === 关系网络影响（Phase 8） ===
        // 扫描NPC最显著的关系，影响对应行为权重
        if(typeof RelationshipEngine !== 'undefined'){
            try {
                var topRel = _findStrongestRelationship(npc);
                if(topRel && topRel.score !== 0){
                    var relBonus = RelationshipEngine.getRelationshipWeightModifier(
                        npc, topRel.target, behaviorId
                    );
                    numericWeight += relBonus;
                }
            } catch(e){}
        }

        // === 人格修正 ===
        var personalityWeight = getPersonalityWeight(npc, behaviorId);
        numericWeight += personalityWeight * 5;  // 人格影响 ±10 范围内

        // === 降权衰减 ===
        var decayFactor = _getDecayFactor(npcId, behaviorId);
        numericWeight *= decayFactor;

        // === 概率判定 ===
        // weight越大越容易触发，最低12%最高90%
        var triggerChance = Math.min(0.9, Math.max(0.12, numericWeight / 50));
        var canTrigger = Math.random() < triggerChance;

        return {
            weight: Math.round(numericWeight * 10) / 10,
            triggerChance: Math.round(triggerChance * 100) + '%',
            canTrigger: canTrigger,
            reason: canTrigger ? '权重触发' : '概率未命中'
        };
    }

    // ============================================================
    // 行为后处理: 记录 + 降权
    // ============================================================

    function onBehaviorExecuted(npcId, npcName, behaviorId, round){
        _pushRecentBehavior(npcId, behaviorId);
        BehaviorAnalytics.record(npcId, npcName, behaviorId, round);

        // 降权：同NPC同行为连续命中则衰减
        if(_isRecentDuplicate(npcId, behaviorId, 2)){
            decayBehaviorWeight(npcId, behaviorId);
        }
    }

    // ============================================================
    // EventBus监听: 自动记录
    // ============================================================

    var _stabilizerListenerRegistered = false;

    function _onBehaviorEvent(payload){
        if(!payload) return;
        var round = 0;
        try { if(typeof gameState !== 'undefined') round = gameState.roundCount || 0; } catch(e){}
        // 修复: 统一使用 behaviorId（executeBehavior 和 cold_war execute 都发送 behaviorId）
        var bId = payload.behaviorId || payload.behavior || 'unknown';
        onBehaviorExecuted(payload.npcId, payload.npcName || '?', bId, round);
    }

    function _initStabilizerListener(){
        if(_stabilizerListenerRegistered) return;
        _stabilizerListenerRegistered = true;
        if(typeof EventBus !== 'undefined'){
            EventBus.on('npc:behavior', _onBehaviorEvent);
        }
    }

    _initStabilizerListener();

    // ============================================================
    // Part 7: 性能保护
    // ============================================================

    /** 自动裁剪所有内部日志 */
    function trimAllLogs(){
        // _recentBehaviorCache清理
        var maxPerNpc = 10;
        for(var k in _recentBehaviorCache){
            var arr = _recentBehaviorCache[k];
            if(arr.length > maxPerNpc) _recentBehaviorCache[k] = arr.slice(-maxPerNpc);
        }
        // _recentNarrativeCache
        if(_recentNarrativeCache.length > _maxRecentNarratives){
            _recentNarrativeCache = _recentNarrativeCache.slice(-_maxRecentNarratives);
        }
        // _behaviorWeightDecay清理过期
        var now = Date.now();
        // (简化：保留最近100个)
        var keys = Object.keys(_behaviorWeightDecay);
        if(keys.length > 100){
            var toDelete = keys.slice(0, keys.length - 80);
            for(var i = 0; i < toDelete.length; i++){
                delete _behaviorWeightDecay[toDelete[i]];
            }
        }
    }

    /** 500回合保护: 定期调用 */
    function protectLongRun(){
        trimAllLogs();
        // 返回健康状态
        return healthCheck();
    }

    // ============================================================
    // Part 8: 系统健康检查
    // ============================================================

    function healthCheck(){
        var behaviorCacheSize = Object.keys(_recentBehaviorCache).length;
        var narrativeCacheSize = _recentNarrativeCache.length;
        var decayKeys = Object.keys(_behaviorWeightDecay).length;
        var analyticsTotal = 0;
        try { var r = BehaviorAnalytics.getRoundStats(); analyticsTotal = r.totalBehaviors || 0; } catch(e){}
        var activeCooldowns = 0;
        try {
            if(typeof AIBehaviorSystem !== 'undefined'){
                var cds = AIBehaviorSystem._behaviorCooldowns || {};
                for(var k in cds){
                    for(var bk in cds[k]){ activeCooldowns++; }
                }
            }
        } catch(e){}

        var warnings = [];
        if(behaviorCacheSize > 20) warnings.push('behaviorCache 过大: ' + behaviorCacheSize);
        if(narrativeCacheSize > 200) warnings.push('narrativeCache 过大: ' + narrativeCacheSize);
        if(decayKeys > 80) warnings.push('降权表 过大: ' + decayKeys);
        if(analyticsTotal > 5000) warnings.push('analytics 总记录超5k');
        if(!_stabilizerListenerRegistered) warnings.push('EventBus监听未注册');

        return {
            behaviorCacheSize: behaviorCacheSize,
            narrativeCacheSize: narrativeCacheSize,
            decayKeys: decayKeys,
            analyticsTotal: analyticsTotal,
            activeCooldowns: activeCooldowns,
            listenerRegistered: _stabilizerListenerRegistered,
            warnings: warnings,
            ok: warnings.length === 0
        };
    }

    // ============================================================
    // Part 9: AI调试控制台
    // ============================================================

    var AIDebugPanel = {
        /** 行为触发排行榜 */
        behaviorRanking: function(){
            return BehaviorAnalytics.getBehaviorRanking();
        },
        /** NPC状态快照 */
        npcStatus: function(npcId){
            if(npcId !== undefined){
                return BehaviorAnalytics.getNpcProfile(npcId);
            }
            // 所有NPC
            if(!gameState || !gameState.npcs) return [];
            var results = [];
            for(var i = 0; i < gameState.npcs.length; i++){
                var npc = gameState.npcs[i];
                var p = BehaviorAnalytics.getNpcProfile(npc.id);
                p.status = npc.status || '?';
                p.stress = npc.stats ? npc.stats.stress : 0;
                p.name = npc.name || '?';
                results.push(p);
            }
            return results;
        },
        /** 最近叙事 */
        recentNarratives: function(n){
            return _recentNarrativeCache.slice(-(n || 20));
        },
        /** 行为链检测 */
        chainDetection: function(topN){
            return BehaviorAnalytics.getChainAnalysis(topN || 10);
        },
        /** 循环检测 */
        cycleDetection: function(){
            return BehaviorAnalytics.detectCycles();
        },
        /** 权重计算测试 */
        testWeight: function(npcId, behaviorId){
            if(!gameState || !gameState.npcs) return null;
            for(var i = 0; i < gameState.npcs.length; i++){
                if(Number(gameState.npcs[i].id) === Number(npcId)){
                    var npc = gameState.npcs[i];
                    var bDef = null;
                    if(typeof AIBehaviorSystem !== 'undefined'){
                        var bh = AIBehaviorSystem.getBehaviors();
                        for(var j = 0; j < bh.length; j++){
                            if(bh[j].id === behaviorId){ bDef = bh[j]; break; }
                        }
                    }
                    if(!bDef) return { error: '行为未注册: ' + behaviorId };
                    return calculateBehaviorWeight(npc, bDef);
                }
            }
            return { error: 'NPC未找到: ' + npcId };
        },
        /** 完整报告 */
        report: function(){
            return BehaviorAnalytics.report();
        },
        /** 健康检查 */
        health: function(){
            return healthCheck();
        },
        /** 帮助 */
        help: function(){
            console.log('%c\u{1F9E0} AIDebugPanel 可用命令:', 'font-size:16px;color:#a78bfa');
            console.log('  AIDebugPanel.behaviorRanking()    - 行为触发排行榜');
            console.log('  AIDebugPanel.npcStatus([npcId])   - NPC行为画像');
            console.log('  AIDebugPanel.recentNarratives([n])- 最近叙事文本');
            console.log('  AIDebugPanel.chainDetection([n])  - 行为链检测');
            console.log('  AIDebugPanel.cycleDetection()     - 循环检测');
            console.log('  AIDebugPanel.testWeight(id, bid)  - 权重计算测试');
            console.log('  AIDebugPanel.report()             - 完整分析报告');
            console.log('  AIDebugPanel.health()             - 系统健康检查');
        }
    };

    // ============================================================
    // 暴露
    // ============================================================

    return {
        // Analytics (Part 1)
        BehaviorAnalytics: BehaviorAnalytics,
        // 去重 & 权重 (Part 2 & 3)
        calculateBehaviorWeight: calculateBehaviorWeight,
        calculateMemoryInfluence: calculateMemoryInfluence,
        decayBehaviorWeight: decayBehaviorWeight,
        onBehaviorExecuted: onBehaviorExecuted,
        _isRecentDuplicate: _isRecentDuplicate,
        _isNarrativeDuplicate: _isNarrativeDuplicate,
        // 人格 (Part 4)
        ensurePersonality: ensurePersonality,
        getPersonalityWeight: getPersonalityWeight,
        PERSONALITY_MODIFIERS: PERSONALITY_MODIFIERS,
        // 软限制 (Part 5)
        applySoftClamp: applySoftClamp,
        // 性能 & 健康 (Part 7 & 8)
        protectLongRun: protectLongRun,
        healthCheck: healthCheck,
        trimAllLogs: trimAllLogs,
        // 调试面板 (Part 9)
        AIDebugPanel: AIDebugPanel,
        resetAll: function(){
            _recentBehaviorCache = {};
            _recentNarrativeCache = [];
            _behaviorWeightDecay = {};
            BehaviorAnalytics.resetAll();
        }
    };
})();

// 全局暴露
window.AIStabilizer = AIStabilizer;
window.BehaviorAnalytics = AIStabilizer.BehaviorAnalytics;
window.AIDebugPanel = AIStabilizer.AIDebugPanel;
