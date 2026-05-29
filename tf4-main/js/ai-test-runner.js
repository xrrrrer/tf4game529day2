// === js/ai-test-runner.js — AI系统稳定性验证 v1.0 ===
// Phase 验证: 压力测试 / 性能监控 / 死循环检测 / 内存检查
// 加载顺序: 在所有AI模块之后（ai-stabilizer.js之后）
// 不修改任何现有游戏逻辑，纯观察+统计+报告

var AITestRunner = (function(){
    'use strict';

    // ============ 内部统计 ============
    var _stats = {
        totalRounds: 0,
        totalBehaviors: 0,
        totalStateChanges: 0,
        totalEvents: 0,
        totalNarratives: 0,
        maxEventLogLength: 0,
        behaviorHits: {},        // behaviorId → count
        npcBehaviorHits: {},     // npcId → count
        behaviorPerRound: [],    // [count, ...]
        stateChangesPerRound: [],// [count, ...]
        eventsPerRound: [],      // [count, ...]
        narrativesPerRound: [],  // [count, ...]
        stateFlipHistory: {},    // npcId → [stateId, ...] (最近5个)
        warnings: []
    };

    var _hooksInstalled = false;
    var _running = false;
    var _startTime = 0;
    var _lastNpcBehaviors = {};  // npcId → lastBehaviorId (跨回合追踪)
    var _npcBehaviorStreak = {}; // npcId:behaviorId → streak count

    // ============ EventBus 钩子 ============

    function _installHooks(){
        if(_hooksInstalled) return;
        _hooksInstalled = true;

        // Hook 1: 统计EventBus事件总数
        if(typeof EventBus !== 'undefined'){
            var _origEmit = EventBus.emit;
            EventBus.emit = function(event, payload){
                if(_running) _stats.totalEvents++;
                return _origEmit.call(this, event, payload);
            };

            // Hook 2: 追踪 npc:behavior 事件
            EventBus.on('npc:behavior', function(payload){
                if(!_running || !payload) return;
                _stats.totalBehaviors++;
                var bId = payload.behaviorId || payload.behavior || 'unknown';
                _stats.behaviorHits[bId] = (_stats.behaviorHits[bId] || 0) + 1;
                _stats.npcBehaviorHits[payload.npcId] = (_stats.npcBehaviorHits[payload.npcId] || 0) + 1;
            });

            // Hook 3: 追踪 npc:behaviorExecuted 事件
            EventBus.on('npc:behaviorExecuted', function(payload){
                if(!_running || !payload) return;
                var bId = payload.behavior || 'unknown';
                _stats.behaviorHits[bId] = (_stats.behaviorHits[bId] || 0) + 1;
            });

            // Hook 4: 追踪 npc:stateChanged 状态切换
            EventBus.on('npc:stateChanged', function(payload){
                if(!_running || !payload) return;
                _stats.totalStateChanges++;
                // 记录最近5个状态用于翻转检测
                var npcId = payload.npcId;
                if(!_stats.stateFlipHistory[npcId]) _stats.stateFlipHistory[npcId] = [];
                _stats.stateFlipHistory[npcId].push(payload.to || payload.newState || '?');
                if(_stats.stateFlipHistory[npcId].length > 5) _stats.stateFlipHistory[npcId].shift();
            });
        }

        // Hook 5: 叙事追踪 — 直接读取 BehaviorNarrator 内部计数器
        // (BehaviorNarrator 在 npc:behaviorExecuted 事件中生成叙事)

        // Hook 6: Hook AIBehaviorSystem.tick 以追踪每回合行为数
        if(typeof AIBehaviorSystem !== 'undefined'){
            var _origTick = AIBehaviorSystem.tick;
            AIBehaviorSystem.tick = function(){
                if(!_running) return _origTick.call(this);
                var results = _origTick.call(this);
                _stats.behaviorPerRound.push(results ? results.length : 0);
                // 追踪连续同行为
                if(results){
                    for(var i = 0; i < results.length; i++){
                        var r = results[i];
                        var npcId = r.npcId;
                        var bId = r.behaviorId;
                        var lastBId = _lastNpcBehaviors[npcId];
                        if(lastBId === bId){
                            var key = npcId + ':' + bId;
                            _npcBehaviorStreak[key] = (_npcBehaviorStreak[key] || 1) + 1;
                            if(_npcBehaviorStreak[key] >= 3){
                                _stats.warnings.push('[连续行为] NPC#' + npcId + ' (' + (r.npcName||'?') + ') 连续' + _npcBehaviorStreak[key] + '回合执行 ' + bId);
                            }
                        } else {
                            // 重置streak
                            for(var k in _npcBehaviorStreak){
                                if(k.indexOf(npcId + ':') === 0) delete _npcBehaviorStreak[k];
                            }
                        }
                        _lastNpcBehaviors[npcId] = bId;
                    }
                }
                return results;
            };
        }

        // Hook 7: 追踪 AIStateMachine.evaluateAll 状态切换数
        if(typeof AIStateMachine !== 'undefined' && AIStateMachine.evaluateAll){
            var _origEvalAll = AIStateMachine.evaluateAll;
            AIStateMachine.evaluateAll = function(){
                if(!_running) return _origEvalAll.call(this);
                var beforeChanges = _stats.totalStateChanges;
                var result = _origEvalAll.call(this);
                var roundChanges = _stats.totalStateChanges - beforeChanges;
                _stats.stateChangesPerRound.push(roundChanges);
                return result;
            };
        }

        console.log('%c[AITestRunner] 钩子已安装，等待 runAITest(rounds) 调用', 'color:#a78bfa');
    }

    // ============ 死循环/异常检测 ============

    function _detectAnomalies(currentRound){
        var w = [];

        // 1. 同NPC连续3+回合同一行为 (在Hook中实时检测)
        // 已通过 _npcBehaviorStreak 追踪

        // 2. eventLog > 500
        if(gameState && gameState.eventLog && gameState.eventLog.length > 500){
            w.push('[eventLog溢出] 长度=' + gameState.eventLog.length + ' > 500');
        }
        _stats.maxEventLogLength = Math.max(
            _stats.maxEventLogLength,
            (gameState && gameState.eventLog ? gameState.eventLog.length : 0)
        );

        // 3. 单回合行为 > 20
        var lastRoundBehaviors = _stats.behaviorPerRound[_stats.behaviorPerRound.length - 1] || 0;
        if(lastRoundBehaviors > 20){
            w.push('[行为爆发] 第' + currentRound + '回合触发了 ' + lastRoundBehaviors + ' 个行为 (>20)');
        }

        // 4. 状态来回切换检测 (同一NPC在最近5次状态变化中出现 A→B→A 模式)
        for(var npcId in _stats.stateFlipHistory){
            var hist = _stats.stateFlipHistory[npcId];
            if(hist.length >= 3){
                // 检测 A→B→A 模式
                for(var i = 0; i < hist.length - 2; i++){
                    if(hist[i] === hist[i+2] && hist[i] !== hist[i+1]){
                        w.push('[状态翻转] NPC#' + npcId + ' 状态来回切换: ' + hist[i] + '→' + hist[i+1] + '→' + hist[i+2]);
                        break; // 每个NPC只报告一次
                    }
                }
            }
        }

        // 5. Narrative重复检测
        if(_stats.totalNarratives > _stats.totalBehaviors * 1.5){
            w.push('[Narrative刷屏] 叙事数(' + _stats.totalNarratives + ')远超行为数(' + _stats.totalBehaviors + ')');
        }

        // 6. 事件爆炸检测
        if(_stats.totalEvents > currentRound * 30){
            w.push('[EventBus爆炸] 总事件' + _stats.totalEvents + ' 超过 ' + currentRound + '回合×30的阈值');
        }

        return w;
    }

    // ============ 每回合模拟 ============

    function _simulateOneRound(roundNum){
        if(typeof StatSystem === 'undefined') return;

        // 快照叙事计数
        var narrativeBefore = 0;
        try {
            if(typeof BehaviorNarrator !== 'undefined' && BehaviorNarrator.getNarrativeCount){
                narrativeBefore = BehaviorNarrator.getNarrativeCount();
            }
        } catch(e){}

        // 模拟_lifecycleDecay的核心流程（不调用generateRound，不修改UI）
        StatSystem.batch(function(){
            StatSystem.tickAll();       // NPC数值衰减
            StatSystem.tickWorld();     // 世界数值衰减
        });

        // AI状态机评估
        if(typeof AIStateMachine !== 'undefined'){
            AIStateMachine.tickCooldowns();
            AIStateMachine.evaluateAll();
        }

        // NPC记忆固化
        if(typeof NPCMemory !== 'undefined'){
            NPCMemory.consolidateAll();
        }

        // AI行为系统
        var beforeBehaviors = _stats.totalBehaviors;
        if(typeof AIBehaviorSystem !== 'undefined'){
            AIBehaviorSystem.tickCooldowns();
            AIBehaviorSystem.tick();
        }
        var roundBehaviors = _stats.totalBehaviors - beforeBehaviors;
        var beforeEvents = _stats.totalEvents;

        // AI稳定器
        if(typeof AIStabilizer !== 'undefined'){
            AIStabilizer.protectLongRun();
        }

        // DebugMonitor快照
        if(typeof DebugMonitor !== 'undefined'){
            DebugMonitor.onRoundTick();
        }

        // 记录叙事增量
        var narrativeAfter = 0;
        try {
            if(typeof BehaviorNarrator !== 'undefined' && BehaviorNarrator.getNarrativeCount){
                narrativeAfter = BehaviorNarrator.getNarrativeCount();
            }
        } catch(e){}
        var roundNarratives = Math.max(0, narrativeAfter - narrativeBefore);
        _stats.totalNarratives += roundNarratives;
        _stats.narrativesPerRound.push(roundNarratives);

        // 记录事件增量
        var roundEvents = _stats.totalEvents - beforeEvents;
        _stats.eventsPerRound.push(roundEvents);
    }

    // ============ 主测试入口 ============

    /**
     * 执行AI系统稳定性测试
     * @param {number} rounds - 模拟回合数 (推荐 100/300/500)
     * @param {object} opts - 可选配置
     * @param {boolean} opts.silent - 静默模式（不输出console）
     * @param {boolean} opts.fastMode - 快速模式（跳过部分检测每10回合）
     * @returns {object} 完整测试报告
     */
    function runAITest(rounds, opts){
        rounds = Math.max(1, parseInt(rounds) || 100);
        opts = opts || {};

        // 前置检查
        if(!gameState || !gameState.npcs || gameState.npcs.length === 0){
            console.error('[AITestRunner] 无法运行：gameState.npcs 为空，请先开始游戏');
            return { error: 'GAME_NOT_STARTED', message: '请先在浏览器中开始一局游戏后再运行测试' };
        }

        // 重置统计
        _resetStats();

        // 安装钩子
        _installHooks();

        _running = true;
        _startTime = performance.now();

        if(!opts.silent){
            console.group('%c\u{1F9EA} AI系统稳定性测试 · 开始', 'font-size:16px;color:#a78bfa');
            console.log('%c模拟回合数: ' + rounds + ' | NPC数量: ' + gameState.npcs.length, 'color:#c4b5fd');
        }

        // 保存原始状态快照
        var snapshotBefore = _takeSnapshot();

        // 执行模拟
        for(var r = 0; r < rounds; r++){
            _simulateOneRound(r + 1);

            // 每10回合做一次异常检测（快速模式下）
            if(opts.fastMode && (r + 1) % 10 === 0){
                var anoms = _detectAnomalies(r + 1);
                for(var a = 0; a < anoms.length; a++){
                    if(_stats.warnings.indexOf(anoms[a]) === -1){
                        _stats.warnings.push(anoms[a]);
                    }
                }
            }

            _stats.totalRounds++;
        }

        // 最终异常检测
        if(!opts.fastMode){
            for(var rr = 1; rr <= rounds; rr++){
                var finalAnoms = _detectAnomalies(rr);
                for(var fa = 0; fa < finalAnoms.length; fa++){
                    if(_stats.warnings.indexOf(finalAnoms[fa]) === -1){
                        _stats.warnings.push(finalAnoms[fa]);
                    }
                }
            }
        } else {
            var lastCheck = _detectAnomalies(rounds);
            for(var lc = 0; lc < lastCheck.length; lc++){
                if(_stats.warnings.indexOf(lastCheck[lc]) === -1){
                    _stats.warnings.push(lastCheck[lc]);
                }
            }
        }

        var elapsed = Math.round((performance.now() - _startTime) * 10) / 10;
        _running = false;

        // 快照对比
        var snapshotAfter = _takeSnapshot();

        // 构建报告
        var report = _buildReport(rounds, elapsed, snapshotBefore, snapshotAfter);

        // 输出到console
        if(!opts.silent){
            _printReport(report);
        }

        // 写入 DebugMonitor
        _writeToDebugMonitor(report, elapsed);

        // 写入 AIStabilizer.healthCheck()
        _writeToHealthCheck(report);

        return report;
    }

    // ============ 快照工具 ============

    function _takeSnapshot(){
        var snap = {
            eventLogLength: gameState && gameState.eventLog ? gameState.eventLog.length : 0,
            npcCount: gameState && gameState.npcs ? gameState.npcs.length : 0,
            roundCount: gameState ? (gameState.roundCount || 0) : 0,
            npcStats: [],
            memoryEstimate: 0
        };
        if(gameState && gameState.npcs){
            for(var i = 0; i < gameState.npcs.length; i++){
                var n = gameState.npcs[i];
                snap.npcStats.push({
                    id: n.id,
                    name: n.name || '?',
                    status: n.status || '?',
                    stress: n.stats ? n.stats.stress : 0,
                    friend: n.stats ? n.stats.friend : 0,
                    love: n.stats ? n.stats.love : 0,
                    vinegar: n.stats ? n.stats.vinegar : 0
                });
            }
        }
        // 内存估算
        snap.memoryEstimate = _estimateMemory();
        return snap;
    }

    function _estimateMemory(){
        var bytes = 0;
        // eventLog
        if(gameState && gameState.eventLog){
            bytes += JSON.stringify(gameState.eventLog).length;
        }
        // BehaviorAnalytics
        if(typeof BehaviorAnalytics !== 'undefined' && BehaviorAnalytics._behaviorHits){
            bytes += JSON.stringify(BehaviorAnalytics._behaviorHits).length;
            bytes += JSON.stringify(BehaviorAnalytics._chainPairs || {}).length;
        }
        // AIStabilizer caches
        if(typeof AIStabilizer !== 'undefined'){
            var hc = AIStabilizer.healthCheck();
            if(hc) bytes += hc.behaviorCacheSize * 200 + hc.narrativeCacheSize * 300;
        }
        return Math.round(bytes / 1024 * 10) / 10; // KB
    }

    // ============ 报告构建 ============

    function _buildReport(rounds, elapsedMs, snapBefore, snapAfter){
        // 行为频率统计
        var behaviorRanking = [];
        for(var k in _stats.behaviorHits){
            behaviorRanking.push({ id: k, count: _stats.behaviorHits[k] });
        }
        behaviorRanking.sort(function(a,b){ return b.count - a.count; });

        // 最活跃NPC
        var npcRanking = [];
        for(var nk in _stats.npcBehaviorHits){
            npcRanking.push({ npcId: parseInt(nk), count: _stats.npcBehaviorHits[nk] });
        }
        npcRanking.sort(function(a,b){ return b.count - a.count; });

        // 平均每回合行为数
        var avgBehaviorsPerRound = rounds > 0 ? Math.round(_stats.totalBehaviors / rounds * 10) / 10 : 0;

        // 每回合行为峰值
        var maxBehaviorsOneRound = 0;
        for(var i = 0; i < _stats.behaviorPerRound.length; i++){
            if(_stats.behaviorPerRound[i] > maxBehaviorsOneRound) maxBehaviorsOneRound = _stats.behaviorPerRound[i];
        }

        // 状态切换峰值
        var maxStateChangesOneRound = 0;
        for(var j = 0; j < _stats.stateChangesPerRound.length; j++){
            if(_stats.stateChangesPerRound[j] > maxStateChangesOneRound) maxStateChangesOneRound = _stats.stateChangesPerRound[j];
        }

        // 循环行为检测
        var cycleBehaviors = [];
        if(typeof BehaviorAnalytics !== 'undefined'){
            cycleBehaviors = BehaviorAnalytics.detectCycles();
        }

        // 状态稳定性评估
        var stabilityScore = _calcStabilityScore();

        return {
            testConfig: {
                rounds: rounds,
                elapsedMs: elapsedMs,
                npcCount: snapBefore.npcCount,
                timestamp: new Date().toISOString()
            },
            behaviorStats: {
                totalBehaviors: _stats.totalBehaviors,
                uniqueBehaviors: Object.keys(_stats.behaviorHits).length,
                avgPerRound: avgBehaviorsPerRound,
                maxPerRound: maxBehaviorsOneRound,
                ranking: behaviorRanking.slice(0, 10),
                mostActiveNpc: npcRanking.length > 0 ? npcRanking[0] : null
            },
            stateStats: {
                totalStateChanges: _stats.totalStateChanges,
                maxPerRound: maxStateChangesOneRound,
                flipFlops: _countFlipFlops()
            },
            eventStats: {
                totalEvents: _stats.totalEvents,
                avgPerRound: rounds > 0 ? Math.round(_stats.totalEvents / rounds * 10) / 10 : 0,
                totalNarratives: _stats.totalNarratives
            },
            memoryStats: {
                eventLogLength: snapAfter.eventLogLength,
                eventLogGrowth: snapAfter.eventLogLength - snapBefore.eventLogLength,
                memoryEstimateKB: snapAfter.memoryEstimate,
                memoryGrowthKB: Math.round((snapAfter.memoryEstimate - snapBefore.memoryEstimate) * 10) / 10
            },
            anomalyStats: {
                totalWarnings: _stats.warnings.length,
                warnings: _stats.warnings.slice(0, 50), // 最多50条
                cycles: cycleBehaviors.slice(0, 10),
                stabilityScore: stabilityScore
            },
            verdict: _genVerdict(stabilityScore, _stats.warnings.length)
        };
    }

    function _calcStabilityScore(){
        var score = 100;
        // 扣分项
        if(_stats.warnings.length > 0) score -= _stats.warnings.length * 2;
        if(_stats.maxEventLogLength > 500) score -= 15;
        if(_stats.maxEventLogLength > 1000) score -= 15;
        if(_stats.totalBehaviors > _stats.totalRounds * 15) score -= 10;
        if(_stats.totalEvents > _stats.totalRounds * 30) score -= 15;
        if(_stats.totalNarratives > _stats.totalBehaviors * 2) score -= 10;
        var flips = _countFlipFlops();
        if(flips > 5) score -= flips;
        return Math.max(0, score);
    }

    function _countFlipFlops(){
        var count = 0;
        for(var npcId in _stats.stateFlipHistory){
            var hist = _stats.stateFlipHistory[npcId];
            for(var i = 0; i < hist.length - 2; i++){
                if(hist[i] === hist[i+2] && hist[i] !== hist[i+1]) count++;
            }
        }
        return count;
    }

    function _genVerdict(score, warningCount){
        if(score >= 90) return { level: 'PASS', emoji: '\u2705', text: '系统稳定，未检测到明显异常' };
        if(score >= 70) return { level: 'WARN', emoji: '\u26a0\ufe0f', text: '检测到 ' + warningCount + ' 个警告，建议关注' };
        if(score >= 50) return { level: 'FAIL', emoji: '\u274c', text: '系统存在 ' + warningCount + ' 个问题，需要修复' };
        return { level: 'CRITICAL', emoji: '\u{1f6a8}', text: '严重不稳定！' + warningCount + ' 个异常需要立即处理' };
    }

    // ============ 输出 ============

    function _printReport(report){
        var cfg = report.testConfig;
        var bh = report.behaviorStats;
        var st = report.stateStats;
        var ev = report.eventStats;
        var mem = report.memoryStats;
        var an = report.anomalyStats;
        var v = report.verdict;

        console.group('%c\u{1F4CA} AI稳定性测试报告', 'font-size:16px;color:#a78bfa;font-weight:bold');
        console.log('%c\u2501\u2501\u2501 测试配置', 'color:#c4b5fd');
        console.table({
            '模拟回合': cfg.rounds,
            '耗时(ms)': cfg.elapsedMs,
            'NPC数量': cfg.npcCount,
            '平均ms/回合': Math.round(cfg.elapsedMs / cfg.rounds * 10) / 10
        });

        console.log('%c\u2501\u2501\u2501 行为统计', 'color:#c4b5fd');
        console.table({
            '总行为数': bh.totalBehaviors,
            '不重复行为': bh.uniqueBehaviors,
            '平均/回合': bh.avgPerRound,
            '峰值/回合': bh.maxPerRound,
            '最活跃NPC': bh.mostActiveNpc ? ('#' + bh.mostActiveNpc.npcId + ' (' + bh.mostActiveNpc.count + '次)') : '无'
        });
        if(bh.ranking.length > 0){
            console.log('%c行为频率TOP10:', 'color:#a78bfa');
            console.table(bh.ranking);
        }

        console.log('%c\u2501\u2501\u2501 状态统计', 'color:#c4b5fd');
        console.table({
            '状态切换总数': st.totalStateChanges,
            '峰值/回合': st.maxPerRound,
            '翻转检测': st.flipFlops + ' 次'
        });

        console.log('%c\u2501\u2501\u2501 事件统计', 'color:#c4b5fd');
        console.table({
            'EventBus事件': ev.totalEvents,
            '平均/回合': ev.avgPerRound,
            'Narrative叙事': ev.totalNarratives
        });

        console.log('%c\u2501\u2501\u2501 内存统计', 'color:#c4b5fd');
        console.table({
            'eventLog长度': mem.eventLogLength,
            'eventLog增长': mem.eventLogGrowth,
            '内存估算(KB)': mem.memoryEstimateKB,
            '内存增长(KB)': mem.memoryGrowthKB
        });

        console.log('%c\u2501\u2501\u2501 异常检测', 'color:' + (an.totalWarnings > 0 ? '#fca5a5' : '#86efac'));
        console.table({
            '警告总数': an.totalWarnings,
            '循环行为': an.cycles.length,
            '稳定性评分': an.stabilityScore + '/100'
        });
        if(an.warnings.length > 0){
            console.warn('%c\u26a0\ufe0f 警告列表 (' + an.warnings.length + '条):', 'color:#fca5a5');
            for(var i = 0; i < Math.min(an.warnings.length, 20); i++){
                console.warn('  ' + (i+1) + '. ' + an.warnings[i]);
            }
            if(an.warnings.length > 20){
                console.warn('  ... 还有 ' + (an.warnings.length - 20) + ' 条警告');
            }
        }

        console.log('%c\u2501\u2501\u2501 判定: ' + v.emoji + ' ' + v.level + ' - ' + v.text,
            'font-size:14px;font-weight:bold;color:' + (v.level === 'PASS' ? '#86efac' : v.level === 'WARN' ? '#fde047' : '#fca5a5'));
        console.groupEnd();
    }

    function _writeToDebugMonitor(report, elapsedMs){
        if(typeof DebugMonitor === 'undefined') return;
        try {
            if(DebugMonitor.logEvent){
                DebugMonitor.logEvent({
                    type: 'ai_test_complete',
                    rounds: report.testConfig.rounds,
                    elapsed: elapsedMs,
                    behaviors: report.behaviorStats.totalBehaviors,
                    warnings: report.anomalyStats.totalWarnings,
                    score: report.anomalyStats.stabilityScore,
                    verdict: report.verdict.level
                });
            }
        } catch(e){ /* 静默 */ }
    }

    function _writeToHealthCheck(report){
        if(typeof AIStabilizer === 'undefined') return;
        try {
            var hc = AIStabilizer.healthCheck();
            // healthCheck返回的信息已包含缓存状态
            console.log('%c[AITestRunner] healthCheck结果:', 'color:#a78bfa', hc);
        } catch(e){ /* 静默 */ }
    }

    // ============ 快捷方法 ============

    /** 快速100回合测试 */
    function quickTest(){
        return runAITest(100, { fastMode: true });
    }

    /** 标准300回合测试 */
    function standardTest(){
        return runAITest(300);
    }

    /** 深度500回合测试 */
    function deepTest(){
        return runAITest(500);
    }

    /** 获取当前统计快照（不中断运行中的测试） */
    function getSnapshot(){
        return {
            running: _running,
            totalRounds: _stats.totalRounds,
            totalBehaviors: _stats.totalBehaviors,
            totalStateChanges: _stats.totalStateChanges,
            totalEvents: _stats.totalEvents,
            totalNarratives: _stats.totalNarratives,
            warnings: _stats.warnings.slice()
        };
    }

    /** 重置统计 */
    function _resetStats(){
        _stats = {
            totalRounds: 0,
            totalBehaviors: 0,
            totalStateChanges: 0,
            totalEvents: 0,
            totalNarratives: 0,
            maxEventLogLength: 0,
            behaviorHits: {},
            npcBehaviorHits: {},
            behaviorPerRound: [],
            stateChangesPerRound: [],
            eventsPerRound: [],
            narrativesPerRound: [],
            stateFlipHistory: {},
            warnings: []
        };
        _lastNpcBehaviors = {};
        _npcBehaviorStreak = {};
    }

    function resetAll(){
        _resetStats();
        _hooksInstalled = false;
        _running = false;
        console.log('%c[AITestRunner] 已重置', 'color:#a78bfa');
    }

    // ============ 暴露 ============

    return {
        runAITest: runAITest,
        quickTest: quickTest,
        standardTest: standardTest,
        deepTest: deepTest,
        getSnapshot: getSnapshot,
        resetAll: resetAll,
        _installHooks: _installHooks,
        _stats: _stats
    };
})();

// 全局暴露
window.AITestRunner = AITestRunner;

console.log('%c\u{1F9EA} AITestRunner 已就绪 | runAITest(100) / quickTest() / standardTest() / deepTest()',
    'color:#a78bfa;font-size:12px');
