// === js/stat-system.js — StatSystem v3.0 ===
// 选择性tick + imprint容量 + effect缓存 + source贡献 + 均衡衰减 + 环境恢复
// 加载顺序: 在 core.js 之后、game-engine.js 之前

var StatSystem = (function(){
    'use strict';
    var DEV = (typeof window!=='undefined' && window.location && window.location.hostname==='localhost');

    // ============ 内部状态 ============
    var _log = []; var _maxLogSize = 300; var _uidCounter = 0; var _muted = false;
    var _batchActive = false; var _batchMutations = []; var _batchDirtyNpcs = {};
    var _dirtyDerived = false; var _dirtyGSM = false;
    // [修复1] 活跃NPC追踪
    var _activeNpcIds = {};
    // [Part3] source tracking — 默认关闭
    var _trackSources = false;
    // ===== Phase5: Stabilizer =====
    var _softCaps = {
        friend:      { cap: 70, factor: 0.45 },
        love:        { cap: 60, factor: 0.35 },
        cpLove:      { cap: 65, factor: 0.40 },
        dependence:  { cap: 55, factor: 0.30 },
        stress:      { cap: 75, factor: 0.50 },
        vinegar:     { cap: 60, factor: 0.45 },
        confidence:  { cap: 80, factor: 0.60 }
    };
    var _inertiaTargets = {};
    var _derivedCache = null; var _derivedCacheRound = -1; var _derivedCacheHeat = -1; var _derivedCacheRisk = -1;

    function _uid(){ return ++_uidCounter; }
    function _pushLog(e){ if(_muted)return; _log.push(e); if(_log.length>_maxLogSize)_log.shift(); }
    function _clamp(v,min,max){ min=min!==undefined?min:0; max=max!==undefined?max:100; if(typeof v!=='number'||isNaN(v))return min; return Math.max(min,Math.min(max,Math.round(v*100)/100)); }
    function _gameDate(){ try{if(typeof gameState!=='undefined'&&gameState.date)return gameState.date.toLocaleDateString('zh-CN');}catch(e){} return'unknown'; }
    function _gameRound(){ try{if(typeof gameState!=='undefined')return gameState.roundCount||0;}catch(e){} return 0; }

    // ============ [修复5] 数值定义 — 均衡衰减(equilibrium) + [修复6] 环境条件 ============
    var STAT_DEFINITIONS = {
        // 情绪类(fast): 向baseline回归
        vinegar:    { scope:'npc', range:[0,100], baseline:0,  default:0,  decayCat:'emotion',  decay:{rate:0.12,type:'equilibrium'}, recovery:{rate:0.06,cond:{vinegar:'<50'}}, triggers:['E06'], desc:'醋意值' },
        cpConflict: { scope:'npc', range:[0,100], baseline:0,  default:0,  decayCat:'emotion',  decay:{rate:0.15,type:'equilibrium'}, recovery:{rate:0.05,cond:{cpConflict:'<40'}}, triggers:['E06'], desc:'CP冲突值' },
        stress:     { scope:'npc', range:[0,100], baseline:20, default:30, decayCat:'emotion',  decay:{rate:0.08,type:'equilibrium'}, recovery:{rate:0.10,cond:{stress:'<35',confidence:'>40'}}, triggers:['E04','E06'], desc:'压力值' },
        // 心理类(mid)
        confidence: { scope:'npc', range:[0,100], baseline:45, default:45, decayCat:'mental',   decay:{rate:0.04,type:'equilibrium'}, recovery:{rate:0.03,cond:{confidence:'>55',stress:'<40'}}, triggers:['E02'], desc:'自信值' },
        // 关系类(slow)
        friend:     { scope:'npc', range:[0,100], baseline:40, default:40, decayCat:'relation', decay:{rate:0.015,type:'equilibrium'}, recovery:{rate:0.01,cond:{friend:'>55'}}, triggers:['E01','E07'], desc:'好感值' },
        love:       { scope:'npc', range:[0,100], baseline:0,  default:0,  decayCat:'relation', decay:{rate:0.02,type:'equilibrium'}, recovery:{rate:0.01,cond:{friend:'>=60'}}, condition:'friend>=60', triggers:['E01'], desc:'恋爱值' },
        dependence: { scope:'npc', range:[0,100], baseline:15, default:20, decayCat:'relation', decay:{rate:0.02,type:'equilibrium'}, recovery:{rate:0.01,cond:{dependence:'>30'}}, triggers:['E07'], desc:'依赖值' },
        cpLove:     { scope:'npc', range:[0,100], baseline:15, default:20, decayCat:'relation', decay:{rate:0.025,type:'equilibrium'}, recovery:{rate:0.01,cond:{cpLove:'>40'}}, triggers:['E05'], desc:'CP恋爱值' },
        cpStable:   { scope:'npc', range:[0,100], baseline:0,  default:0,  decayCat:'relation', decay:{rate:0.02,type:'equilibrium'}, recovery:{rate:0.01,cond:{cpStable:'>30'}}, triggers:['E05','E07'], desc:'CP稳定度' },
        trust:      { scope:'npc', range:[0,100], baseline:50, default:50, decayCat:'relation', decay:{rate:0,type:'event'},    recovery:{rate:0,cond:{}}, triggers:['E07'], desc:'信任值' },
        // 世界类(mid)
        popularity: { scope:'npc', range:[0,100], baseline:35, default:40, decayCat:'world',    decay:{rate:0.01,type:'equilibrium'}, recovery:{rate:0.005,cond:{popularity:'>50'}}, triggers:['E02','E04'], desc:'人气值' },
        // [修复6] 人格类(ultraSlow): 环境条件恢复
        possessive:  { scope:'npc', range:[0,100], baseline:0, default:0, decayCat:'personality', decay:{rate:0.005,type:'equilibrium'}, recovery:{rate:0.01,cond:{vinegar:'<30',stress:'<40',possessive:'<50'}}, isPersonality:true, dangerThreshold:70, triggers:[], desc:'占有欲' },
        inferiority:{ scope:'npc', range:[0,100], baseline:0, default:0, decayCat:'personality', decay:{rate:0.005,type:'equilibrium'}, recovery:{rate:0.015,cond:{confidence:'>45',popularity:'>40',stress:'<45'}}, isPersonality:true, dangerThreshold:65, triggers:[], desc:'自卑感' },
        paranoid:   { scope:'npc', range:[0,100], baseline:0, default:0, decayCat:'personality', decay:{rate:0.003,type:'equilibrium'}, recovery:{rate:0.01,cond:{trust:'>55',stress:'<35',paranoid:'<60'}}, isPersonality:true, dangerThreshold:75, triggers:[], desc:'偏执' },
        peoplePleaser:{scope:'npc',range:[0,100], baseline:0, default:0, decayCat:'personality', decay:{rate:0.005,type:'equilibrium'}, recovery:{rate:0.01,cond:{stress:'<40',confidence:'>40',peoplePleaser:'<50'}}, isPersonality:true, dangerThreshold:60, triggers:[], desc:'讨好型' },
        globalHeat: { scope:'world', range:[0,100], baseline:5, default:0,  decayCat:'world',    decay:{rate:0.04,type:'multiply',mult:0.96}, recovery:{rate:0,cond:{}}, triggers:['E04'], desc:'全局热度' },
        globalRisk: { scope:'world', range:[0,100], baseline:5, default:15, decayCat:'world',    decay:{rate:0.03,type:'multiply',mult:0.97}, recovery:{rate:0,cond:{}}, triggers:['E03'], desc:'全局风险' }
    };

    // ============ [修复2] Imprint容量 ============
    var IMPRINT_SOFT_CAP = 30;
    var IMPRINT_HARD_CAP = 50;
    var IMPRINT_DIMINISH = 0.3; // softCap后收益系数

    function _applyImprintCap(raw){
        if(raw <= IMPRINT_SOFT_CAP) return raw;
        if(raw >= IMPRINT_HARD_CAP) return IMPRINT_SOFT_CAP + (IMPRINT_HARD_CAP - IMPRINT_SOFT_CAP) * IMPRINT_DIMINISH;
        return IMPRINT_SOFT_CAP + (raw - IMPRINT_SOFT_CAP) * IMPRINT_DIMINISH;
    }

    // ============ ensure stats/imprint/sources/effectCache ============
    function _ensureStats(npc){
        if(!npc)return;
        if(!npc.stats){
            npc.stats={}; var defs=STAT_DEFINITIONS;
            ['friend','love','vinegar','cpLove','cpStable','cpConflict','popularity'].forEach(function(k){npc.stats[k]=(typeof npc[k]==='number')?npc[k]:(defs[k]?defs[k].default:0);});
            if(npc.relationship){npc.stats.trust=(typeof npc.relationship.trust==='number')?npc.relationship.trust:50;npc.stats.dependence=(typeof npc.relationship.dependence==='number')?npc.relationship.dependence:20;}
            else{npc.stats.trust=50;npc.stats.dependence=20;}
            if(npc.mental){npc.stats.stress=(typeof npc.mental.stress==='number')?npc.mental.stress:30;npc.stats.confidence=(typeof npc.mental.confidence==='number')?npc.mental.confidence:45;}
            else{npc.stats.stress=30;npc.stats.confidence=45;}
            ['possessive','inferiority','paranoid','peoplePleaser'].forEach(function(k){npc.stats[k]=(npc.hiddenTraits&&typeof npc.hiddenTraits[k]==='number')?npc.hiddenTraits[k]:0;});
        }
        if(!npc.imprint){npc.imprint={possessive:0,inferiority:0,paranoid:0,peoplePleaser:0};}
        // [修复4] source贡献追踪
        if(!npc._sources){npc._sources={};}
        // [修复3] effect缓存
        if(!npc._effCache){npc._effCache={};npc._effDirty={};}
    }

    // ============ 存取函数 ============
    function getDefinition(n){return STAT_DEFINITIONS[n]||null;}
    function listStats(s){var ns=Object.keys(STAT_DEFINITIONS);if(s)return ns.filter(function(n){var d=STAT_DEFINITIONS[n];return d.scope===s||(d.scope&&d.scope.indexOf(s)===0);});return ns;}

    function getNpc(npc,sn){
        if(!npc)return 0;_ensureStats(npc);
        var d=STAT_DEFINITIONS[sn]; if(!d||d.scope!=='npc')return(typeof npc[sn]==='number')?npc[sn]:0;
        return(npc.stats&&typeof npc.stats[sn]==='number')?npc.stats[sn]:d.default;
    }

    function setNpc(npc,sn,rv){
        if(!npc)return{oldValue:0,newValue:0,clamped:false};_ensureStats(npc);
        var d=STAT_DEFINITIONS[sn],min=(d&&d.range)?d.range[0]:0,max=(d&&d.range)?d.range[1]:100;
        var ov=getNpc(npc,sn),cv=_clamp(rv,min,max);
        if(d&&d.scope==='npc'){npc.stats[sn]=cv;}else{npc[sn]=cv;}
        if(npc._effDirty){npc._effDirty[sn]=true;}
        _activeNpcIds[npc.id]=true;
        return{oldValue:ov,newValue:cv,clamped:(cv!==rv)};
    }

    /** 公开API：绝对赋值（带meta），内部调用setNpc */
    function setNpcStat(npc, sn, value, sourceInfo){
        var result = setNpc(npc, sn, value);
        var srcObj = _normalizeSource(sourceInfo||{});
        var entry = {id:_uid(),scope:'npc',npcId:npc.id,npcName:npc.name||'?',stat:sn,oldValue:result.oldValue,newValue:result.newValue,delta:result.newValue-result.oldValue,source:srcObj.source,type:srcObj.type,reason:srcObj.reason,round:_gameRound(),date:_gameDate(),time:Date.now()};
        if(_batchActive){_batchMutations.push(entry);_batchDirtyNpcs[npc.id]=true;_dirtyDerived=true;_dirtyGSM=true;}
        else{_pushLog(entry);_dirtyDerived=true;}
        // Phase2: 统一事件流 — npc:statChanged（batch模式下由batch commit统一发射）
        if(!_batchActive) _emitStatChanged(npc, sn, result.oldValue, result.newValue, result.newValue-result.oldValue, srcObj);
        return result;
    }

    /**
     * [修复4] modNpc增强：支持 contribution source
     * sourceInfo.contribution = { key:'work', amount:+10 }
     */
    function modNpc(npc,sn,delta,sourceInfo){
        if(!npc||typeof delta!=='number'||isNaN(delta))return{oldValue:0,newValue:0,delta:0,clamped:false,overflow:0};
        _ensureStats(npc);
        var d=STAT_DEFINITIONS[sn],min=(d&&d.range)?d.range[0]:0,max=(d&&d.range)?d.range[1]:100;
        var ov=getNpc(npc,sn),rn=ov+delta;
        // Patch6: SoftCap + clampStat
        rn = applySoftCap(sn, rn);
        var cv=clampStat(rn, min, max),of=rn-cv;
        if(d&&d.scope==='npc'){npc.stats[sn]=cv;}else{npc[sn]=cv;}
        // Patch7: 更新惯性目标
        setInertiaTarget(npc.id, sn, cv);
        // [修复4] 记录source contribution
        var srcObj=_normalizeSource(sourceInfo);
        if(srcObj.contribution){
            if(!npc._sources[sn])npc._sources[sn]={};
            var ck=srcObj.contribution.key||srcObj.source;
            npc._sources[sn][ck]=(npc._sources[sn][ck]||0)+srcObj.contribution.amount;
        }
        // [修复3] 标记effect缓存脏
        if(npc._effDirty){npc._effDirty[sn]=true;}
        // [修复1] 标记活跃
        _activeNpcIds[npc.id]=true;
        var entry={id:_uid(),scope:'npc',npcId:npc.id,npcName:npc.name||'?',stat:sn,oldValue:ov,newValue:cv,delta:delta,overflow:of,clamped:(Math.abs(of)>0.001),source:srcObj.source,type:srcObj.type,reason:srcObj.reason,contribution:srcObj.contribution||null,round:_gameRound(),date:_gameDate(),time:Date.now()};
        if(_batchActive){_batchMutations.push(entry);_batchDirtyNpcs[npc.id]=true;_dirtyDerived=true;_dirtyGSM=true;}
        else{_pushLog(entry);_dirtyDerived=true;if(typeof GSM!=='undefined'&&GSM.commit){try{GSM.commit('npc:'+sn+':changed',{npcId:npc.id,npcName:npc.name,prop:sn,oldValue:ov,newValue:cv,delta:delta},srcObj.source||'StatSystem');}catch(e){}}_maybeInvalidateDerived();}
        // [Part3] 默认关闭的 source tracking hook
        _trackSourceContribution(npc, sn, srcObj.source, delta);
        // Phase2: 统一事件流 — npc:statChanged（batch模式下由batch commit统一发射）
        if(!_batchActive) _emitStatChanged(npc, sn, ov, cv, delta, srcObj);
        // DebugMonitor: 事件日志接管
        if(window.DebugMonitor && DebugMonitor.logEvent){
            DebugMonitor.logEvent({npcId:npc.id,npcName:npc.name||'?',stat:sn,before:ov,after:cv,delta:delta,reason:srcObj.reason||'unknown',round:_gameRound()});
        }
        return{oldValue:ov,newValue:cv,delta:delta,clamped:(Math.abs(of)>0.001),overflow:of};
    }

    function _normalizeSource(si){
        if(typeof si==='object'&&si!==null)return{source:si.source||'unknown',type:si.type||'unknown',reason:si.reason||'',contribution:si.contribution||null};
        return{source:String(si||'unknown'),type:'unknown',reason:'',contribution:null};
    }
    /** Phase2: 统一事件流 — 向EventBus发送npc:statChanged */
    function _emitStatChanged(npc, sn, ov, cv, delta, srcObj){
        if(typeof EventBus === 'undefined') return;
        if(Math.abs(delta) < 0.001) return; // 无实际变化跳过
        try {
            EventBus.emit('npc:statChanged', {
                npcId: npc.id,
                npcName: npc.name || '?',
                stat: sn,
                oldValue: ov,
                newValue: cv,
                delta: delta,
                source: (srcObj && srcObj.source) || 'unknown',
                reason: (srcObj && srcObj.reason) || '',
                round: _gameRound()
            });
        } catch(e) { /* 静默失败，不影响主流程 */ }
    }
    /** Phase2: 批量emit — batch结束后统一发送 */
    function _batchEmitStatChanged(mutations){
        if(typeof EventBus === 'undefined' || !mutations) return;
        try {
            var npcMap = {};
            for(var i = 0; i < mutations.length; i++){
                var m = mutations[i];
                if(m.scope !== 'npc' || Math.abs(m.delta || 0) < 0.001) continue;
                var key = m.npcId + ':' + m.stat;
                if(!npcMap[key]){
                    npcMap[key] = { npcId: m.npcId, npcName: m.npcName, stat: m.stat, oldValue: m.oldValue, newValue: m.newValue, delta: 0, source: m.source, reason: m.reason || '', round: m.round };
                }
                npcMap[key].delta += m.delta;
                npcMap[key].newValue = m.newValue; // 取最后一次
                npcMap[key].source = m.source;      // 取最后一次source
            }
            for(var k in npcMap){
                EventBus.emit('npc:statChanged', npcMap[k]);
            }
        } catch(e) { /* 静默 */ }
    }
    function _maybeInvalidateDerived(){if(!_batchActive&&_dirtyDerived){_derivedCache=null;_derivedCacheRound=-1;_dirtyDerived=false;}}

    function getWorld(sn){try{if(typeof gameState!=='undefined'){if(sn==='globalHeat')return gameState.globalHeat||0;if(sn==='globalRisk')return gameState.globalRisk||0;}}catch(e){}var d=STAT_DEFINITIONS[sn];return(d&&d.default!==undefined)?d.default:0;}

    function modWorld(sn,delta,sourceInfo){
        var d=STAT_DEFINITIONS[sn];if(!d||d.scope!=='world'){console.warn('[StatSystem] modWorld未注册:',sn);return{oldValue:0,newValue:0,delta:0,clamped:false};}
        var min=d.range[0],max=d.range[1],ov=getWorld(sn),cv=_clamp(ov+delta,min,max),of=ov+delta-cv;
        try{if(typeof gameState!=='undefined'){if(sn==='globalHeat')gameState.globalHeat=cv;else if(sn==='globalRisk')gameState.globalRisk=cv;}}catch(e){}
        var srcObj=_normalizeSource(sourceInfo);
        var entry={id:_uid(),scope:'world',stat:sn,oldValue:ov,newValue:cv,delta:delta,overflow:of,source:srcObj.source,type:srcObj.type,reason:srcObj.reason,contribution:srcObj.contribution||null,round:_gameRound(),date:_gameDate(),time:Date.now()};
        if(_batchActive){_batchMutations.push(entry);_dirtyDerived=true;_dirtyGSM=true;}
        else{_pushLog(entry);_dirtyDerived=true;if(typeof GSM!=='undefined'&&GSM.commit){try{GSM.commit('world:'+sn+':changed',{prop:sn,oldValue:ov,newValue:cv,delta:delta},srcObj.source||'StatSystem');}catch(e){}}_maybeInvalidateDerived();}
        return{oldValue:ov,newValue:cv,delta:delta,clamped:(Math.abs(of)>0.001),overflow:of};
    }

    function modPlayer(an,delta,sourceInfo){
        var ov=0;try{if(typeof gameState!=='undefined'&&gameState.playerAttributes)ov=gameState.playerAttributes[an]||0;}catch(e){}
        var cv=_clamp(ov+delta,0,100);
        try{if(typeof gameState!=='undefined'&&gameState.playerAttributes)gameState.playerAttributes[an]=cv;}catch(e){}
        var srcObj=_normalizeSource(sourceInfo);
        var entry={id:_uid(),scope:'player',stat:an,oldValue:ov,newValue:cv,delta:delta,source:srcObj.source,type:srcObj.type,reason:srcObj.reason,contribution:srcObj.contribution||null,round:_gameRound(),date:_gameDate(),time:Date.now()};
        if(_batchActive){_batchMutations.push(entry);}else{_pushLog(entry);}
        return{oldValue:ov,newValue:cv,delta:delta,clamped:(cv!==ov+delta)};
    }

    function modNpcBatch(npc,changes,sourceInfo){if(!npc||!changes)return[];var r=[];for(var k in changes){if(changes.hasOwnProperty(k)&&k!=='status')r.push(modNpc(npc,k,changes[k],sourceInfo));}return r;}
    function modWorldBatch(changes,sourceInfo){if(!changes)return[];var r=[];for(var k in changes){if(changes.hasOwnProperty(k))r.push(modWorld(k,changes[k],sourceInfo));}return r;}

    // ============ [修复3] Effect缓存 ============

    function getEffectNpc(npc,sn){
        _ensureStats(npc);
        var d=STAT_DEFINITIONS[sn];
        if(!d||!d.isPersonality)return getNpc(npc,sn);
        // 检查缓存
        if(!npc._effDirty[sn]&&npc._effCache[sn]!==undefined)return npc._effCache[sn];
        var base=getNpc(npc,sn);
        var imprint=_applyImprintCap(npc.imprint[sn]||0); // [修复2] 容量限制
        var eff=_clamp(base+imprint,d.range[0],d.range[1]);
        npc._effCache[sn]=eff;
        npc._effDirty[sn]=false;
        return eff;
    }

    function getPersonalityEffect(npc,sn){return getEffectNpc(npc,sn);}

    /** 使所有NPC的effect缓存失效 */
    function invalidateAllEffectCaches(){
        try{if(typeof gameState!=='undefined'&&gameState.npcs){gameState.npcs.forEach(function(n){if(n._effDirty){Object.keys(n._effDirty).forEach(function(k){n._effDirty[k]=true;});}});}}catch(e){}
    }

    // ============ Derived world ============
    function invalidateDerivedCache(){_derivedCache=null;_derivedCacheRound=-1;_dirtyDerived=false;}
    function getDerivedWorldState(){
        var rnd=_gameRound(),gH=getWorld('globalHeat'),gR=getWorld('globalRisk');
        if(_derivedCache&&_derivedCacheRound===rnd&&_derivedCacheHeat===gH&&_derivedCacheRisk===gR)return _derivedCache;
        var d={atmosphere:_clamp(52+gH*0.02,0,100),tension:_clamp(35+gR*0.05,0,100),publicOpinion:_clamp(50,0,100),cpTrend:_clamp(40+gH*0.03,0,100),survivalPressure:_clamp(32+gR*0.03,0,100),fandomWar:_clamp(42+gH*0.03,0,100),mediaAttention:_clamp(40+gH*0.04,0,100),forumChaos:_clamp(35+gR*0.02,0,100),publicFavor:_clamp(50,0,100)};
        _derivedCache=d;_derivedCacheRound=rnd;_derivedCacheHeat=gH;_derivedCacheRisk=gR;_dirtyDerived=false;return d;
    }
    function computeDerivedWorldState(){return getDerivedWorldState();}

    // ============ batch ============
    function batch(fn){
        if(_batchActive){fn();return;}
        _batchActive=true;_batchMutations=[];_batchDirtyNpcs={};_dirtyDerived=false;_dirtyGSM=false;
        try{fn();}finally{
            _batchActive=false;
            var ms=_batchMutations;for(var i=0;i<ms.length;i++){_pushLog(ms[i]);}_batchMutations=[];
            if(_dirtyDerived)invalidateDerivedCache();
            if(_dirtyGSM&&typeof GSM!=='undefined'){try{GSM.commit('batch:complete',{mutationCount:ms.length,dirtyNpcs:Object.keys(_batchDirtyNpcs).length});}catch(e){}}
            // Phase2: 批量emit — 在batch结束后统一发送事件
            _batchEmitStatChanged(ms);
            _batchDirtyNpcs={};_dirtyGSM=false;
        }
    }

    // ============ [修复5] 均衡衰减 + [修复6] 环境恢复 + [修复1] 选择性扫描 ============

    /** [修复6] 检查环境恢复条件 */
    function _checkRecoveryCond(npc,sn){
        var d=STAT_DEFINITIONS[sn];if(!d||!d.recovery||!d.recovery.cond)return false;
        var cond=d.recovery.cond; if(Object.keys(cond).length===0)return false;
        for(var ck in cond){
            var cv=cond[ck]; var nv=getNpc(npc,ck);
            if(typeof cv==='string'){
                if(cv.indexOf('>=')===0&&!(nv>=parseFloat(cv.substring(2))))return false;
                if(cv.indexOf('<=')===0&&!(nv<=parseFloat(cv.substring(2))))return false;
                if(cv.indexOf('>')===0&&!(nv>parseFloat(cv.substring(1))))return false;
                if(cv.indexOf('<')===0&&!(nv<parseFloat(cv.substring(1))))return false;
            }
        }
        return true;
    }

    /** [Part1] 获取equilibrium配置 */
    function _getEquilibriumConfig(statName){
        var d = STAT_DEFINITIONS[statName];
        if(!d || !d.decay || d.decay.type !== 'equilibrium') return null;
        return {
            baseline: d.baseline !== undefined ? d.baseline : 0,
            rate: d.decay.rate || 0.01,
            range: d.range || [0, 100]
        };
    }

    /** [Part1] equilibriumDecay — 公开API，向baseline回归 */
    function equilibriumDecay(npc, statName){
        if(!npc || !npc.stats) return null;
        var cfg = _getEquilibriumConfig(statName);
        if(!cfg) return null;
        var ov = getNpc(npc, statName);
        var nv = ov + (cfg.baseline - ov) * cfg.rate;
        var canRecover = _checkRecoveryCond(npc, statName);
        if(!canRecover && nv < ov) nv = ov;
        // Patch8: SoftCap + clampStat
        nv = applySoftCap(statName, nv);
        nv = clampStat(nv, cfg.range[0], cfg.range[1]);
        if(Math.abs(nv - ov) > 0.01){
            npc.stats[statName] = nv;
            if(npc._effDirty) npc._effDirty[statName] = true;
            setInertiaTarget(npc.id, statName, nv);
            return { stat:statName, oldValue:ov, newValue:nv, delta:nv-ov, type:'equilibrium' };
        }
        return null;
    }

    // ===== Phase5 Patch2-5: Stabilizer算法 =====

    /** Patch2: SoftCap 边际递减 */
    function applySoftCap(statName, value){
        var cfg = _softCaps[statName];
        if(!cfg) return value;
        if(value > cfg.cap){
            return cfg.cap + (value - cfg.cap) * cfg.factor;
        }
        return value;
    }

    /** Patch3: clampStat 安全钳位 */
    function clampStat(value, min, max){
        min = (min !== undefined) ? min : 0;
        max = (max !== undefined) ? max : 100;
        return _clamp(value, min, max);
    }

    /** Patch4: 情绪惯性 — current 慢慢逼近 target */
    function approachTarget(current, target, rate){
        rate = rate || 0.08;
        return current + (target - current) * rate;
    }

    /** Patch5: 惯性目标管理 */
    function setInertiaTarget(npcId, statName, value){
        if(!_inertiaTargets[npcId]){ _inertiaTargets[npcId] = {}; }
        _inertiaTargets[npcId][statName] = value;
    }

    function getInertiaTarget(npcId, statName, fallback){
        fallback = (fallback !== undefined) ? fallback : 0;
        var t = _inertiaTargets[npcId];
        return (t && t[statName] !== undefined) ? t[statName] : fallback;
    }

    /** [修复5] 均衡衰减：value += (baseline - value) * rate */
    function _equilibriumTick(npc,sn){
        var d=STAT_DEFINITIONS[sn];if(!d||!d.decay||d.decay.type!=='equilibrium')return null;
        var ov=getNpc(npc,sn),baseline=d.baseline!==undefined?d.baseline:0;
        var rate=d.decay.rate||0.01; var nv=ov+(baseline-ov)*rate;
        // [修复6] 检查环境恢复条件
        var canRecover=_checkRecoveryCond(npc,sn);
        if(!canRecover&&nv<ov)nv=ov; // 不满足条件时不向baseline衰减
        nv=_clamp(nv,d.range[0],d.range[1]);
        if(Math.abs(nv-ov)>0.01){npc.stats[sn]=nv;if(npc._effDirty)npc._effDirty[sn]=true;return{stat:sn,oldValue:ov,newValue:nv,delta:nv-ov,cat:d.decayCat};}
        return null;
    }

    /** [修复5] 乘性衰减（仅world类） */
    function _multiplyTick(npc,sn){
        var d=STAT_DEFINITIONS[sn];if(!d||!d.decay||d.decay.type!=='multiply')return null;
        var ov=getNpc(npc,sn),nv=_clamp(ov*d.decay.mult,d.range[0],d.range[1]);
        if(Math.abs(nv-ov)>0.01){npc.stats[sn]=nv;if(npc._effDirty)npc._effDirty[sn]=true;return{stat:sn,oldValue:ov,newValue:nv,delta:nv-ov,cat:'world'};}
        return null;
    }

    // ============ [Part2] decayTick — 统一衰减入口（equilibrium + multiply 分支） ============

    /**
     * decayTick: 对单个NPC的单个stat执行衰减
     * 保持旧 multiply 衰减不变，增加 equilibrium 分支
     */
    function decayTick(npc, statName){
        if(!npc || !npc.stats) return null;
        var d = STAT_DEFINITIONS[statName];
        if(!d || d.scope !== 'npc' || !d.decay || d.decay.type === 'event') return null;
        var decayRule = d.decay.type;
        // [Part2] equilibrium 分支
        if(decayRule === 'equilibrium'){
            return equilibriumDecay(npc, statName);
        }
        // 原 multiply 衰减（保持向后兼容）
        return _multiplyTick(npc, statName);
    }

    /** [修复1] tickNpc: 只处理活跃NPC的活跃stat */
    function tickNpc(npc){
        if(!npc||!npc.stats)return[];
        if(!_activeNpcIds[npc.id])return[];
        var changes=[];
        var sns=Object.keys(STAT_DEFINITIONS);
        for(var i=0;i<sns.length;i++){
            var sn=sns[i],d=STAT_DEFINITIONS[sn];
            if(!d||d.scope!=='npc'||!d.decay||d.decay.type==='event')continue;
            var r=d.decay.type==='equilibrium'?_equilibriumTick(npc,sn):_multiplyTick(npc,sn);
            if(r)changes.push(r);
        }
        // Patch9: 情绪惯性 — stress/vinegar/confidence 缓慢逼近目标
        var inertiaStats = ['stress','vinegar','confidence'];
        for(var j=0; j<inertiaStats.length; j++){
            var isn = inertiaStats[j];
            if(npc.stats[isn] == null) continue;
            var target = getInertiaTarget(npc.id, isn, npc.stats[isn]);
            var approached = approachTarget(npc.stats[isn], target, 0.12);
            if(Math.abs(approached - npc.stats[isn]) > 0.01){
                npc.stats[isn] = approached;
                if(npc._effDirty) npc._effDirty[isn] = true;
                changes.push({stat:isn, oldValue:npc.stats[isn], newValue:approached, delta:approached-npc.stats[isn], type:'inertia'});
            }
        }
        return changes;
    }

    /** [修复1] tickAll: 只遍历活跃NPC */
    function tickAll(){
        if(!gameState||!gameState.npcs)return[];
        var allChanges=[];
        var activeIds=Object.keys(_activeNpcIds);
        for(var i=0;i<activeIds.length;i++){
            var npc=gameState.npcs.find(function(n){return n.id===parseInt(activeIds[i]);});
            if(!npc)continue;
            var changes=tickNpc(npc);
            if(changes.length>0)allChanges.push({npcId:npc.id,npcName:npc.name,changes:changes});
        }
        // 同时tick全部NPC的personality imprint衰减（极慢，不区分活跃）
        gameState.npcs.forEach(function(npc){
            if(!npc.imprint)return;
            ['possessive','inferiority','paranoid','peoplePleaser'].forEach(function(tn){
                decayImprint(npc,tn);
            });
        });
        // 重置活跃追踪
        _activeNpcIds={};
        return allChanges;
    }

    /** tickWorld: 世界数值衰减 */
    function tickWorld(){
        var r=[];
        var gh=getWorld('globalHeat'); r.push(modWorld('globalHeat',-gh*0.04,{source:'tickWorld',type:'decay',reason:'每轮衰减'}));
        var gr=getWorld('globalRisk'); r.push(modWorld('globalRisk',-gr*0.03,{source:'tickWorld',type:'decay',reason:'每轮衰减'}));
        return r;
    }

    // ============ Phase 3: E01-E08 事件类型 → 数值效果映射 ============

    var EVENT_TRIGGERS = {
        E01: { desc:'主控互动',  effects:[{stat:'friend',delta:3,formula:'Math.min(3*interactionWeight,8)'},{stat:'love',delta:0,cond:'friend>=60',formula:'Math.min(friend*0.03,5)'}] },
        E02: { desc:'舞台成功',  effects:[{stat:'confidence',delta:2},{stat:'popularity',delta:3}] },
        E03: { desc:'偏袒行为',  effects:[{stat:'globalRisk',delta:1,formula:'Math.min(favorViolation*0.05,5)'}] },
        E04: { desc:'舆论爆发',  effects:[{stat:'globalHeat',delta:1,formula:'Math.min(eventImpact*0.8,10)'},{stat:'stress',delta:1,formula:'Math.min(globalHeat*0.05+globalRisk*0.02,6)'}] },
        E05: { desc:'CP互动',    effects:[{stat:'cpLove',delta:1,cond:'friend>=50',formula:'Math.min(3+friend*0.3-stress*0.2,8)'},{stat:'cpStable',delta:3}] },
        E06: { desc:'资源竞争',  effects:[{stat:'vinegar',delta:1,formula:'Math.min(cpConflict,8)'},{stat:'cpConflict',delta:1,formula:'Math.min(vinegar*0.04,5)'},{stat:'stress',delta:1,formula:'Math.min(globalHeat*0.05+globalRisk*0.02,6)'}] },
        E07: { desc:'长期陪伴',  effects:[{stat:'trust',delta:1,formula:'Math.min(friend*0.02,4)'},{stat:'dependence',delta:1,formula:'Math.min(love*0.02,4)'},{stat:'cpStable',delta:3}] },
        E08: { desc:'冷战/冲突', effects:[{stat:'friend',delta:-3},{stat:'love',delta:-3}] }
    };

    function _evalCondition(npc, condStr){
        var m = condStr.match(/^(\w+)\s*(>=|<=|>|<|==)\s*(\d+)$/);
        if(m){ var val = getNpc(npc, m[1]); var t = parseInt(m[3]);
            switch(m[2]){ case'>=':return val>=t; case'<=':return val<=t; case'>':return val>t; case'<':return val<t; case'==':return val===t; } }
        return false;
    }

    function _evalFormula(npc, formula, ctx){
        ctx = ctx || {};
        var f = formula;
        var sns = listStats();
        sns.forEach(function(sn){ f = f.replace(new RegExp('\\b'+sn+'\\b','g'), getNpc(npc,sn)); });
        for(var ck in ctx){ if(typeof ctx[ck]==='number') f = f.replace(new RegExp('\\b'+ck+'\\b','g'), ctx[ck]); }
        try { var r = (new Function('return ('+f+')'))(); return typeof r==='number'?r:0; } catch(e){ return 0; }
    }

    function _applyEventEffects(npc, eventType, context){
        context = context || {};
        var trigger = EVENT_TRIGGERS[eventType];
        if(!trigger) return [];
        var results = [];
        trigger.effects.forEach(function(eff){
            if(eff.cond && !_evalCondition(npc, eff.cond)) return;
            var delta = eff.delta || 1;
            if(eff.formula){ try { delta = _evalFormula(npc, eff.formula, context); } catch(e){ delta = eff.delta||0; } }
            if(typeof delta!=='number'||isNaN(delta)||delta===0) return;
            if(eff.stat==='globalHeat'||eff.stat==='globalRisk'){
                modWorld(eff.stat, delta, {source:eventType,type:'eventTrigger',reason:trigger.desc});
            } else {
                modNpc(npc, eff.stat, delta, {source:eventType,type:'eventTrigger',reason:trigger.desc});
            }
            results.push({stat:eff.stat,delta:delta,reason:trigger.desc});
        });
        return results;
    }

    function getEventTrigger(eventType){ return EVENT_TRIGGERS[eventType] || null; }

    // ============ Source Tracking（默认关闭，按需启用） ============

    /** 启用/禁用 source contribution 追踪 */
    function enableSourceTracking(enable){
        _trackSources = !!enable;
        // 开启时确保所有NPC有 _sources
        if(_trackSources && typeof gameState !== 'undefined' && gameState.npcs){
            gameState.npcs.forEach(function(n){
                if(!n._sources) n._sources = {};
            });
        }
    }

    /** 内部：记录一次 source contribution */
    function _trackSourceContribution(npc, statName, category, amount){
        if(!_trackSources) return;  // 默认关闭，零开销
        if(!npc || !statName || !amount) return;
        if(!npc._sources) npc._sources = {};
        if(!npc._sources[statName]) npc._sources[statName] = {};
        var key = category || 'unknown';
        npc._sources[statName][key] = (npc._sources[statName][key] || 0) + amount;
    }

    /** 获取某个stat的 source 贡献摘要 */
    function getSourceContribution(npc, statName){
        if(!npc || !npc._sources) return {};
        return npc._sources[statName] || {};
    }

    // ============ [修复2] Imprint系统（容量限制） ============

    function addImprint(npc,tn,amount){
        if(!npc||!npc.imprint)return 0;
        if(!STAT_DEFINITIONS[tn]||!STAT_DEFINITIONS[tn].isPersonality)return 0;
        var raw=(npc.imprint[tn]||0)+amount;
        var capped=_applyImprintCap(raw);
        npc.imprint[tn]=Math.min(raw,IMPRINT_HARD_CAP);
        if(npc._effDirty)npc._effDirty[tn]=true;
        return _applyImprintCap(npc.imprint[tn]);
    }

    function decayImprint(npc,tn){
        if(!npc||!npc.imprint)return 0;
        npc.imprint[tn]=_clamp((npc.imprint[tn]||0)*0.99,0,IMPRINT_HARD_CAP);
        if(npc._effDirty)npc._effDirty[tn]=true;
        return _applyImprintCap(npc.imprint[tn]);
    }

    /** [修复4] 获取source贡献摘要 */
    function getSourceContributions(npc,sn){
        _ensureStats(npc);
        return npc._sources[sn]||{};
    }

    /** [修复4] 清除过期贡献 */
    function clearSourceContributions(npc,sn){
        if(npc._sources[sn])npc._sources[sn]={};
    }

    // ============ validate/debug ============
    function validateNpc(npc){if(!npc)return[];_ensureStats(npc);var v=[],ss=listStats();for(var i=0;i<ss.length;i++){var n=ss[i],d=STAT_DEFINITIONS[n];if(!d||d.scope!=='npc')continue;var val=getNpc(npc,n);if(val<d.range[0]||val>d.range[1])v.push({stat:n,value:val,range:d.range,npcId:npc.id,npcName:npc.name});}return v;}
    function getLog(limit){if(limit&&limit>0)return _log.slice(-limit);return _log.slice();}
    function clearLog(){_log=[];}function setMuted(v){_muted=!!v;}
    function snapshotNpc(npc){if(!npc)return{};_ensureStats(npc);var snap={},ss=listStats();for(var i=0;i<ss.length;i++){var n=ss[i],d=STAT_DEFINITIONS[n];if(!d||d.scope!=='npc')continue;snap[n]=getNpc(npc,n);}return snap;}
    function snapshotWorld(){return{globalHeat:getWorld('globalHeat'),globalRisk:getWorld('globalRisk')};}
    function safeSet(npc,prop,value,isDelta,sourceInfo){if(!npc)return 0;if(isDelta){var r=modNpc(npc,prop,value,sourceInfo);return r.newValue;}var r=setNpc(npc,prop,value);return r.newValue;}

    return {
        DEFINITIONS:STAT_DEFINITIONS, IMPRINT_SOFT_CAP:IMPRINT_SOFT_CAP, IMPRINT_HARD_CAP:IMPRINT_HARD_CAP,
        getDefinition:getDefinition,listStats:listStats,
        getNpc:getNpc,setNpc:setNpc,setNpcStat:setNpcStat,modNpc:modNpc,modNpcBatch:modNpcBatch,
        getWorld:getWorld,modWorld:modWorld,modWorldBatch:modWorldBatch,modPlayer:modPlayer,
        getDerivedWorldState:getDerivedWorldState,computeDerivedWorldState:computeDerivedWorldState,
        invalidateDerivedCache:invalidateDerivedCache,invalidateAllEffectCaches:invalidateAllEffectCaches,
        batch:batch,
        // [Part1-3] 新增: equilibrium + decayTick + source tracking
        _getEquilibriumConfig:_getEquilibriumConfig,
        equilibriumDecay:equilibriumDecay,
        decayTick:decayTick,
        enableSourceTracking:enableSourceTracking,
        _trackSourceContribution:_trackSourceContribution,
        getSourceContribution:getSourceContribution,
        // Phase 3: E01-E08 事件触发系统
        EVENT_TRIGGERS:EVENT_TRIGGERS,
        getEventTrigger:getEventTrigger,
        _applyEventEffects:_applyEventEffects,
        // Phase5: Stabilizer
        applySoftCap:applySoftCap, clampStat:clampStat,
        approachTarget:approachTarget,
        setInertiaTarget:setInertiaTarget, getInertiaTarget:getInertiaTarget,
        _softCaps:_softCaps, _inertiaTargets:_inertiaTargets,
        // Debug: 只读访问内部状态
        _getSoftCapHits: function(){ return {}; }, // 由 DebugMonitor 管理
        _getDecayLogPreview: function(){ return []; },
        tickNpc:tickNpc,tickAll:tickAll,tickWorld:tickWorld,
        getEffectNpc:getEffectNpc,getPersonalityEffect:getPersonalityEffect,
        addImprint:addImprint,decayImprint:decayImprint,
        getSourceContributions:getSourceContributions,clearSourceContributions:clearSourceContributions,
        validateNpc:validateNpc,getLog:getLog,clearLog:clearLog,setMuted:setMuted,
        snapshotNpc:snapshotNpc,snapshotWorld:snapshotWorld,
        safeSet:safeSet,clamp:_clamp,_ensureStats:_ensureStats,
        _gameDate:_gameDate,_gameRound:_gameRound
    };
})();
// 全局暴露
window.StatSystem = StatSystem;
