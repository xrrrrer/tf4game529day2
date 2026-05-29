// === js/ai-relationship-engine.js — 关系网络演化系统 v1.0 ===
// Phase 8: 记忆→关系分→行为权重→小团体→长期演化
// 加载顺序: 在 ai-stabilizer.js 之后、ai-test-runner.js 之前
// 依赖: gameState, AIStabilizer, AIBehaviorSystem, EventBus

var RelationshipEngine = (function(){
    'use strict';

    // ============================================================
    // 关系等级常量
    // ============================================================
    var LEVELS = {
        soulmate:    { min: 40,  label: '灵魂伴侣', emoji: '\ud83d\udc9e' },
        close:       { min: 20,  label: '亲密',     emoji: '\ud83e\udd1d' },
        friendly:    { min: 5,   label: '友好',     emoji: '\ud83d\ude0a' },
        neutral:     { min: -5,  label: '普通',     emoji: '\ud83d\ude10' },
        awkward:     { min: -20, label: '尴尬',     emoji: '\ud83d\ude2c' },
        hostile:     { min: -40, label: '敌对',     emoji: '\ud83d\udca2' },
        enemy:       { min: -99, label: '仇敌',     emoji: '\ud83d\udc80' }
    };

    // ============================================================
    // 缓存
    // ============================================================
    var _relationshipCache = null;
    var _cacheDirty = true;
    var _lastScanRound = -1;
    var _scanInterval = 5; // 每5回合扫描一次

    // ============================================================
    // Part 1: getRelationshipScore(npcA, npcB)
    // ============================================================

    /**
     * 根据两个NPC的长期记忆计算关系分数
     * @returns {{ score:number, level:string, tags:string[], details:object }}
     */
    function getRelationshipScore(npcA, npcB){
        // 类型守卫
        if(!npcA || typeof npcA !== 'object' || Array.isArray(npcA)) return _emptyScore();
        if(!npcB || typeof npcB !== 'object' || Array.isArray(npcB)) return _emptyScore();
        if(Number(npcA.id) === Number(npcB.id)) return _emptyScore();

        var aId = String(npcA.id);
        var bId = String(npcB.id);

        var score = 0;
        var tags = [];
        var details = { positive: {}, negative: {} };

        // --- 正向记忆 (+分) ---

        // A→B trusts
        var aTrusts = _safeGetMemVal(npcA, npcB, 'trusts');
        if(aTrusts > 0){ score += aTrusts * 2; details.positive.trusts_a2b = aTrusts; }

        // B→A trusts
        var bTrusts = _safeGetMemVal(npcB, npcA, 'trusts');
        if(bTrusts > 0){ score += bTrusts * 2; details.positive.trusts_b2a = bTrusts; }

        // secretBond (双边共享羁绊)
        var aBond = _safeGetMemVal(npcA, npcB, 'secretBond');
        var bBond = _safeGetMemVal(npcB, npcA, 'secretBond');
        var bond = Math.min(aBond, bBond); // 取最小值代表共同羁绊深度
        if(bond > 0){ score += bond * 3; details.positive.secretBond = bond; tags.push('secret'); }

        // protectedBy (A保护B 或 B保护A)
        var aProtected = _safeGetMemVal(npcB, npcA, 'protectedBy');
        var bProtected = _safeGetMemVal(npcA, npcB, 'protectedBy');
        var prot = aProtected + bProtected;
        if(prot > 0){ score += prot; details.positive.protectedBy = prot; }

        // crush（单向也算）
        var aCrushB = _safeGetMemVal(npcA, npcB, 'crush');
        var bCrushA = _safeGetMemVal(npcB, npcA, 'crush');
        if(aCrushB > 0 && bCrushA > 0){
            score += (aCrushB + bCrushA) * 1.5;
            details.positive.crush_mutual = aCrushB + bCrushA;
            tags.push('mutual_crush');
        } else if(aCrushB > 0){
            score += aCrushB;
            details.positive.crush_a2b = aCrushB;
            tags.push('crush');
        } else if(bCrushA > 0){
            score += bCrushA;
            details.positive.crush_b2a = bCrushA;
            tags.push('crush');
        }

        // --- 负向记忆 (-分) ---

        var aRivals = _safeGetMemVal(npcA, npcB, 'rivals');
        var bRivals = _safeGetMemVal(npcB, npcA, 'rivals');
        var rivals = aRivals + bRivals;
        if(rivals > 0){ score -= rivals * 2; details.negative.rivals = rivals; }

        var aHates = _safeGetMemVal(npcA, npcB, 'hates');
        var bHates = _safeGetMemVal(npcB, npcA, 'hates');
        var hates = aHates + bHates;
        if(hates > 0){ score -= hates * 3; details.negative.hates = hates; }

        var aAwkward = _safeGetMemVal(npcA, npcB, 'awkwardWith');
        var bAwkward = _safeGetMemVal(npcB, npcA, 'awkwardWith');
        var awkward = aAwkward + bAwkward;
        if(awkward > 0){ score -= awkward * 1.5; details.negative.awkwardWith = awkward; }

        // --- 判定等级 ---
        var level = _scoreToLevel(score);

        // --- 标签 ---
        if(score >= 20) tags.push('close');
        if(rivals > 6) tags.push('rivalry');
        if(hates > 8) tags.push('hostile');
        if(awkward > 4) tags.push('awkward');

        // NaN 防御
        if(isNaN(score)) score = 0;

        return {
            score: Math.round(score * 10) / 10,
            level: level.id,
            levelLabel: level.label,
            levelEmoji: level.emoji,
            tags: tags,
            details: details
        };
    }

    function _emptyScore(){
        return { score: 0, level: 'neutral', levelLabel: '普通', levelEmoji: '\ud83d\ude10', tags: [], details: {} };
    }

    function _safeGetMemVal(npc, target, slot){
        try {
            if(!npc || !npc.memory || typeof npc.memory !== 'object') return 0;
            var s = npc.memory[slot];
            if(!s || typeof s !== 'object' || Array.isArray(s)) return 0;
            var val = s[String(target.id)];
            if(typeof val !== 'number' || isNaN(val)) return 0;
            return val;
        } catch(e){ return 0; }
    }

    function _scoreToLevel(score){
        var keys = Object.keys(LEVELS);
        for(var i = 0; i < keys.length; i++){
            var l = LEVELS[keys[i]];
            if(score >= l.min) return { id: keys[i], label: l.label, emoji: l.emoji };
        }
        return { id: 'enemy', label: '仇敌', emoji: '\ud83d\udc80' };
    }

    // ============================================================
    // Part 2: scanRelationshipNetwork()
    // ============================================================

    function scanRelationshipNetwork(){
        if(!gameState || !gameState.npcs || gameState.npcs.length < 2){
            return { friendships:[], rivalries:[], crushChains:[], hostilePairs:[], secretPairs:[] };
        }

        var npcs = gameState.npcs;
        var result = {
            friendships: [],
            rivalries: [],
            crushChains: [],
            hostilePairs: [],
            secretPairs: []
        };

        for(var i = 0; i < npcs.length; i++){
            var a = npcs[i];
            if(!a || typeof a !== 'object' || Array.isArray(a)) continue;
            for(var j = i + 1; j < npcs.length; j++){
                var b = npcs[j];
                if(!b || typeof b !== 'object' || Array.isArray(b)) continue;

                var rel = getRelationshipScore(a, b);

                if(rel.level === 'soulmate' || rel.level === 'close'){
                    result.friendships.push({ a: a.name, b: b.name, aid: a.id, bid: b.id, score: rel.score, level: rel.level });
                }
                if(rel.tags.indexOf('rivalry') !== -1 || rel.tags.indexOf('hostile') !== -1){
                    result.hostilePairs.push({ a: a.name, b: b.name, aid: a.id, bid: b.id, score: rel.score });
                }
                if(rel.level === 'hostile' || rel.level === 'enemy'){
                    result.rivalries.push({ a: a.name, b: b.name, aid: a.id, bid: b.id, score: rel.score });
                }
                if(rel.tags.indexOf('crush') !== -1 || rel.tags.indexOf('mutual_crush') !== -1){
                    result.crushChains.push({ a: a.name, b: b.name, aid: a.id, bid: b.id, mutual: rel.tags.indexOf('mutual_crush') !== -1 });
                }
                if(rel.tags.indexOf('secret') !== -1){
                    result.secretPairs.push({ a: a.name, b: b.name, aid: a.id, bid: b.id });
                }
            }
        }

        // 更新缓存
        _relationshipCache = result;
        _cacheDirty = false;
        if(gameState) _lastScanRound = gameState.roundCount || 0;

        return result;
    }

    function getCachedNetwork(){
        if(_cacheDirty || !_relationshipCache) return scanRelationshipNetwork();
        return _relationshipCache;
    }

    // ============================================================
    // Part 3: 关系对行为权重的影响
    // ============================================================

    /**
     * 获取关系对指定行为的权重加成
     * 由 AIStabilizer.calculateBehaviorWeight 调用
     */
    function getRelationshipWeightModifier(npcA, npcB, behaviorId){
        if(!npcA || !npcB || !behaviorId) return 0;
        var rel = getRelationshipScore(npcA, npcB);
        var modifier = 0;

        // 关系好 → 正向行为加成
        if(rel.score >= 20){
            switch(behaviorId){
                case 'protect_partner':    modifier += 8; break;
                case 'late_night_chat':    modifier += 6; break;
                case 'group_support':      modifier += 5; break;
                case 'high_love_approach': modifier += 7; break;
                case 'silent_observe':     modifier += 3; break;
            }
        } else if(rel.score >= 5){
            switch(behaviorId){
                case 'protect_partner':    modifier += 4; break;
                case 'late_night_chat':    modifier += 3; break;
                case 'group_support':      modifier += 2; break;
                case 'high_love_approach': modifier += 3; break;
            }
        }

        // 关系差 → 负向行为加成
        if(rel.score <= -20){
            switch(behaviorId){
                case 'hidden_competition': modifier += 8; break;
                case 'manipulate_teammate':modifier += 7; break;
                case 'jealous_outburst':   modifier += 6; break;
                case 'fake_distance':      modifier += 5; break;
                case 'cold_war':           modifier += 4; break;
            }
        } else if(rel.score <= -5){
            switch(behaviorId){
                case 'hidden_competition': modifier += 4; break;
                case 'manipulate_teammate':modifier += 3; break;
                case 'jealous_outburst':   modifier += 2; break;
                case 'fake_distance':      modifier += 2; break;
            }
        }

        return modifier;
    }

    // ============================================================
    // Part 4: tickRelationshipEvolution()
    // ============================================================

    function tickRelationshipEvolution(){
        if(!gameState || !gameState.npcs || gameState.npcs.length < 2) return;

        var npcs = gameState.npcs;
        var round = gameState.roundCount || 0;

        for(var i = 0; i < npcs.length; i++){
            var a = npcs[i];
            if(!a || typeof a !== 'object' || Array.isArray(a)) continue;
            for(var j = i + 1; j < npcs.length; j++){
                var b = npcs[j];
                if(!b || typeof b !== 'object' || Array.isArray(b)) continue;

                var trustsAtoB = _safeGetMemVal(a, b, 'trusts');
                var trustsBtoA = _safeGetMemVal(b, a, 'trusts');
                var rivalsAtoB = _safeGetMemVal(a, b, 'rivals');
                var rivalsBtoA = _safeGetMemVal(b, a, 'rivals');
                var crushAtoB = _safeGetMemVal(a, b, 'crush');
                var crushBtoA = _safeGetMemVal(b, a, 'crush');
                var hatesAtoB = _safeGetMemVal(a, b, 'hates');
                var hatesBtoA = _safeGetMemVal(b, a, 'hates');

                // 长期高 trust: friend+1
                if(trustsAtoB > 10 && trustsBtoA > 10){
                    _safeModStat(a, 'friend', 1, '长期信任关系进化');
                    _safeModStat(b, 'friend', 1, '长期信任关系进化');
                }

                // 长期 rival: vinegar+1
                if(rivalsAtoB > 6 || rivalsBtoA > 6){
                    _safeModStat(a, 'vinegar', 1, '长期竞争演化');
                    _safeModStat(b, 'vinegar', 1, '长期竞争演化');
                }

                // 长期 crush → 10%概率变成 secretBond
                if((crushAtoB > 8 && crushBtoA > 8) && Math.random() < 0.1){
                    _safeAddMemory(a, b, 'secretBond', 1);
                    _safeAddMemory(b, a, 'secretBond', 1);
                }

                // 长期 hate → 5%概率触发 emotional_breakdown
                if((hatesAtoB > 10 || hatesBtoA > 10) && Math.random() < 0.05){
                    if(typeof EventBus !== 'undefined'){
                        try {
                            EventBus.emit('npc:emotionalBreakdownTrigger', {
                                npcId: a.id,
                                npcName: a.name,
                                sourceNpcId: b.id,
                                sourceNpcName: b.name,
                                reason: '长期敌意积累',
                                round: round
                            });
                        } catch(e){}
                    }
                }
            }
        }
    }

    function _safeModStat(npc, stat, delta, reason){
        if(typeof StatSystem !== 'undefined'){
            try {
                StatSystem.modNpc(npc, stat, delta, {
                    source: 'relationship_engine',
                    type: 'evolution',
                    reason: reason,
                    system: 'relationship'
                });
            } catch(e){}
        }
    }

    function _safeAddMemory(npc, target, slot, amount){
        if(!npc || !target) return;
        try {
            if(!npc.memory || typeof npc.memory !== 'object') npc.memory = {};
            if(!npc.memory[slot] || typeof npc.memory[slot] !== 'object') npc.memory[slot] = {};
            var key = String(target.id);
            if(typeof npc.memory[slot][key] !== 'number' || isNaN(npc.memory[slot][key])){
                npc.memory[slot][key] = 0;
            }
            npc.memory[slot][key] += amount;
        } catch(e){}
    }

    // ============================================================
    // Part 5: 小团体检测
    // ============================================================

    /**
     * 检测3人以上互相信任的小圈子
     */
    function getCliques(){
        if(!gameState || !gameState.npcs || gameState.npcs.length < 3) return [];
        var npcs = gameState.npcs.filter(function(n){ return n && typeof n === 'object' && !Array.isArray(n); });
        if(npcs.length < 3) return [];

        var cliques = [];
        var exclusionGroups = [];

        // 暴力三循环检测
        for(var i = 0; i < npcs.length; i++){
            for(var j = i + 1; j < npcs.length; j++){
                var trAB = _safeGetMemVal(npcs[i], npcs[j], 'trusts');
                var trBA = _safeGetMemVal(npcs[j], npcs[i], 'trusts');
                if(trAB < 8 || trBA < 8) continue;

                for(var k = j + 1; k < npcs.length; k++){
                    var trAC = _safeGetMemVal(npcs[i], npcs[k], 'trusts');
                    var trCA = _safeGetMemVal(npcs[k], npcs[i], 'trusts');
                    var trBC = _safeGetMemVal(npcs[j], npcs[k], 'trusts');
                    var trCB = _safeGetMemVal(npcs[k], npcs[j], 'trusts');

                    if(trAC >= 8 && trCA >= 8 && trBC >= 8 && trCB >= 8){
                        cliques.push({
                            members: [npcs[i].name, npcs[j].name, npcs[k].name],
                            ids: [npcs[i].id, npcs[j].id, npcs[k].id],
                            trustAvg: Math.round((trAB + trBA + trAC + trCA + trBC + trCB) / 6 * 10) / 10
                        });
                    }
                }
            }
        }

        // 排挤圈：3人对同一目标有 hate
        for(var t = 0; t < npcs.length; t++){
            var haters = [];
            for(var h = 0; h < npcs.length; h++){
                if(h === t) continue;
                var hateVal = _safeGetMemVal(npcs[h], npcs[t], 'hates');
                if(hateVal > 6) haters.push(npcs[h].name);
            }
            if(haters.length >= 3){
                exclusionGroups.push({
                    target: npcs[t].name,
                    targetId: npcs[t].id,
                    haters: haters,
                    count: haters.length
                });
            }
        }

        return {
            cliques: cliques,
            exclusionGroups: exclusionGroups,
            totalCliques: cliques.length,
            totalExclusions: exclusionGroups.length
        };
    }

    // ============================================================
    // Part 6: Debug API
    // ============================================================

    function report(){
        var network = scanRelationshipNetwork();
        var cliques = getCliques();

        console.group('%c\ud83d\udd17 TF4关系网络报告', 'font-size:16px;color:#a78bfa;font-weight:bold');
        console.log('%c好友对 (' + network.friendships.length + ')', 'color:#86efac');
        if(network.friendships.length > 0) console.table(network.friendships.slice(0, 10));

        console.log('%c敌对/竞争 (' + network.hostilePairs.length + ')', 'color:#fca5a5');
        if(network.hostilePairs.length > 0) console.table(network.hostilePairs.slice(0, 10));

        console.log('%c暗恋链 (' + network.crushChains.length + ')', 'color:#f9a8d4');
        if(network.crushChains.length > 0) console.table(network.crushChains.slice(0, 10));

        console.log('%c秘密羁绊 (' + network.secretPairs.length + ')', 'color:#a78bfa');
        if(network.secretPairs.length > 0) console.table(network.secretPairs.slice(0, 10));

        console.log('%c小团体 (' + cliques.totalCliques + ')', 'color:#fde047');
        if(cliques.cliques.length > 0) console.table(cliques.cliques);

        console.log('%c排挤圈 (' + cliques.totalExclusions + ')', 'color:#fca5a5');
        if(cliques.exclusionGroups.length > 0) console.table(cliques.exclusionGroups);

        console.groupEnd();

        return { network: network, cliques: cliques };
    }

    function getNpcRelations(npcId){
        if(!gameState || !gameState.npcs) return [];
        var npc = null;
        for(var i = 0; i < gameState.npcs.length; i++){
            if(Number(gameState.npcs[i].id) === Number(npcId)){ npc = gameState.npcs[i]; break; }
        }
        if(!npc) return [];

        var results = [];
        for(var j = 0; j < gameState.npcs.length; j++){
            var other = gameState.npcs[j];
            if(Number(other.id) === Number(npcId)) continue;
            if(!other || typeof other !== 'object') continue;
            var rel = getRelationshipScore(npc, other);
            rel.targetName = other.name;
            rel.targetId = other.id;
            rel.targetEmoji = other.emoji || '';
            results.push(rel);
        }
        results.sort(function(a,b){ return b.score - a.score; });
        return results;
    }

    function getTopPairs(topN){
        topN = topN || 10;
        if(!gameState || !gameState.npcs) return [];
        var pairs = [];
        var npcs = gameState.npcs;
        for(var i = 0; i < npcs.length; i++){
            if(!npcs[i] || typeof npcs[i] !== 'object') continue;
            for(var j = i + 1; j < npcs.length; j++){
                if(!npcs[j] || typeof npcs[j] !== 'object') continue;
                var rel = getRelationshipScore(npcs[i], npcs[j]);
                pairs.push({
                    a: npcs[i].name, b: npcs[j].name,
                    aid: npcs[i].id, bid: npcs[j].id,
                    score: rel.score, level: rel.level, tags: rel.tags
                });
            }
        }
        pairs.sort(function(a,b){ return b.score - a.score; });
        return pairs.slice(0, topN);
    }

    function getHostilePairs(){
        if(!gameState || !gameState.npcs) return [];
        var result = [];
        var npcs = gameState.npcs;
        for(var i = 0; i < npcs.length; i++){
            if(!npcs[i] || typeof npcs[i] !== 'object') continue;
            for(var j = i + 1; j < npcs.length; j++){
                if(!npcs[j] || typeof npcs[j] !== 'object') continue;
                var rel = getRelationshipScore(npcs[i], npcs[j]);
                if(rel.score <= -5){
                    result.push({
                        a: npcs[i].name, b: npcs[j].name,
                        aid: npcs[i].id, bid: npcs[j].id,
                        score: rel.score, level: rel.level
                    });
                }
            }
        }
        result.sort(function(a,b){ return a.score - b.score; });
        return result;
    }

    // ============================================================
    // 重置
    // ============================================================

    function resetAll(){
        _relationshipCache = null;
        _cacheDirty = true;
        _lastScanRound = -1;
    }

    // ============================================================
    // 暴露
    // ============================================================

    return {
        // 核心
        getRelationshipScore: getRelationshipScore,
        scanRelationshipNetwork: scanRelationshipNetwork,
        tickRelationshipEvolution: tickRelationshipEvolution,
        getRelationshipWeightModifier: getRelationshipWeightModifier,
        getCliques: getCliques,
        // Debug
        report: report,
        getNpcRelations: getNpcRelations,
        getTopPairs: getTopPairs,
        getHostilePairs: getHostilePairs,
        // 缓存
        getCachedNetwork: getCachedNetwork,
        resetAll: resetAll,
        // 常量
        LEVELS: LEVELS,
        _cache: _relationshipCache
    };
})();

// 全局暴露
window.RelationshipEngine = RelationshipEngine;

console.log('%c\ud83d\udd17 RelationshipEngine 已就绪 | 关系网络演化系统 v1.0',
    'color:#a78bfa;font-size:12px');
