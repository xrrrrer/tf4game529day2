// === core.js — gameState + 工具函数 + 弹窗 + 存档 ===
// 所有常量已迁移至 js/constants.js（在 core.js 之前加载）
/*
 * ============ NPC 字段语义约定 v1.0 ============
 *
 * 【单一真实来源 (Single Source of Truth)】
 *   醋意值:       npc.vinegar          ← 唯一源（relationship.jealousy 为预留字段，切勿使用）
 *   好感值:       npc.friend           ← 唯一源
 *   恋爱值:       npc.love             ← 唯一源
 *   技能-声乐:    npc.voice            ← 唯一源
 *   技能-舞蹈:    npc.dance            ← 唯一源
 *   技能-说唱:    npc.rap              ← 唯一源
 *   技能-表现力:  npc.expr             ← 唯一源
 *   情绪状态:     npc.status           ← 唯一源（合法值: VALID_NPC_STATUSES）
 *   信任值:       relationship.trust   ← 唯一源
 *   依赖值:       relationship.dependence ← 唯一源
 *   压力值:       mental.stress        ← 唯一源
 *   自信值:       mental.confidence    ← 唯一源
 *   舞台表现:     career.stagePresence ← 唯一源
 *
 * 【只读镜像 (Read-only Mirrors) — 初始化后不再写，以唯一源为准】
 *   career.vocal          ← 镜像 npc.voice       (不同步，仅保留初始值)
 *   career.dance          ← 镜像 npc.dance       (不同步，仅保留初始值)
 *   career.rap            ← 镜像 npc.rap         (不同步，仅保留初始值)
 *   career.stagePresence  ← 镜像 npc.expr        (不同步，仅保留初始值)
 *
 * 【冻结字段 (Frozen) — 已声明但未激活，后续启用需迁移旧存档】
 *   hiddenTraits.*        ← 全部冻结为 0（5个性格特质，未来激活时需重新设计）
 *   mental.jealousy       ← 冻结（性格嫉妒倾向，非关系醋意）
 *   mental.dependence     ← 冻结（性格依赖倾向，非关系依赖）
 *   mental.anxiety        ← 冻结
 *   mental.burnout        ← 冻结
 *   relationship.jealousy ← 冻结（请使用 npc.vinegar）
 *   relationship.distance ← 冻结
 *   relationship.resentment ← 冻结
 *
 * 【延迟初始化 (Lazy Init) — 当前为空占位，按需填充】
 *   memories: []          ← 延迟（未来用于 NPC 记忆系统）
 *   career.varietySense   ← 延迟（综艺感，按需计算）
 *   career.professionalism← 延迟
 *   career.stamina        ← 延迟
 *
 * 【活跃字段 (Active) — 当前被 gameplay/UI/AI 读写】
 *   [顶层]       friend, love, vinegar, status, cpWith, cpLove, popularity
 *   [顶层]       voice, dance, rap, expr (现役练习生模式同步自 playerAttributes)
 *   [relationship] trust, dependence
 *   [mental]       stress, confidence
 *   [career]       stagePresence
 *
 * 【AI 可读字段】emoji, name, age, personality, status (prompt 构建)
 * 【UI 可读字段】以上全部活跃 + room, focus, group, birthday
 * =========================================
 */
var VALID_NPC_STATUSES=['稳健','微内耗','上升期','内耗','紧绷'];
// [修复2+4+6] createNpcState: stats唯一源 + setter禁止写入 + 镜像实时getter + imprint
function createNpcState(base){
    // 类型守卫：防御字符串/数组/null等非法输入
    if(
        !base ||
        typeof base !== 'object' ||
        Array.isArray(base)
    ){
        console.error(
            '[TF4] createNpcState 收到非法NPC:',
            base
        );
        return {
            id: -1,
            name: '异常NPC',
            broken: true
        };
    }
    var stats = {
        friend:     typeof base.friend     === 'number' ? base.friend     : 40,
        love:       typeof base.love       === 'number' ? base.love       : 0,
        vinegar:    typeof base.vinegar    === 'number' ? base.vinegar    : 0,
        trust:      typeof base.friend     === 'number' ? Math.min(80, base.friend + 10) : 40,
        dependence: 20, stress: 30, confidence: 45,
        cpLove:     typeof base.cpLove     === 'number' ? base.cpLove     : 20,
        cpStable:   typeof base.cpStable   === 'number' ? base.cpStable   : 0,
        cpConflict: typeof base.cpConflict === 'number' ? base.cpConflict : 0,
        popularity: typeof base.popularity === 'number' ? base.popularity : 40,
        possessive:   (base.hiddenTraits&&typeof base.hiddenTraits.possessive==='number')?base.hiddenTraits.possessive:0,
        inferiority:  (base.hiddenTraits&&typeof base.hiddenTraits.inferiority==='number')?base.hiddenTraits.inferiority:0,
        paranoid:     (base.hiddenTraits&&typeof base.hiddenTraits.paranoid==='number')?base.hiddenTraits.paranoid:0,
        peoplePleaser:(base.hiddenTraits&&typeof base.hiddenTraits.peoplePleaser==='number')?base.hiddenTraits.peoplePleaser:0
    };
    if(base.stats){ for(var sk in base.stats){ if(stats.hasOwnProperty(sk)) stats[sk]=base.stats[sk]; } }
    var npc = Object.assign({}, base, {
        stats: stats,
        // [修复6] imprint: 人格创伤印记（恢复极慢）
        imprint: (base.imprint) ? Object.assign({ possessive:0, inferiority:0, paranoid:0, peoplePleaser:0 }, base.imprint) : { possessive:0, inferiority:0, paranoid:0, peoplePleaser:0 },
        career: { vocal:base.voice||40, dance:base.dance||40, rap:base.rap||40, stagePresence:base.expr||40, varietySense:Math.floor((base.popularity||40)*0.8), professionalism:45, stamina:45 },
        memories: base.memories||[],
        careerSummary:'练习生阶段',
        mood:'正常',
        // [Phase7] 长期关系记忆系统 — NPC间互动在内存中的持久痕迹
        memory: (function(seed){
            // 防御：必须为对象
            if(!seed || typeof seed !== 'object' || Array.isArray(seed)) seed = {};
            var _mem = {};
            var slots = ['trusts','hates','crush','rivals','protectedBy','betrayedBy','awkwardWith','secretBond'];
            for(var s = 0; s < slots.length; s++){
                var key = slots[s];
                var val = seed[key];
                _mem[key] = (val && typeof val === 'object' && !Array.isArray(val)) ? val : {};
            }
            return _mem;
        })(base.memory)
    });
    // [修复2] 旧字段：getter 兼容读 / setter 禁止写入
    var _compatKeys = ['friend','love','vinegar','cpLove','cpStable','cpConflict','popularity','trust','dependence','stress','confidence','possessive','inferiority','paranoid','peoplePleaser'];
    _compatKeys.forEach(function(k){
        Object.defineProperty(npc, k, {
            get: function(){ return npc.stats[k]; },
            set: function(v){
                if(typeof StatSystem !== 'undefined' && (window.location && window.location.hostname === 'localhost')){
                    throw new Error('[TF4] 禁止旧字段写入: npc.'+k+'='+v+'。请使用 npc.stats.'+k+' 或 StatSystem.modNpc()');
                }
                console.warn('[TF4] 旧字段写入被忽略: npc.'+k+'='+v+' → 使用 npc.stats.'+k+' 或 StatSystem.modNpc()');
            },
            enumerable: true, configurable: true
        });
    });
    // [修复4] 镜像对象 getter：字段使用实时 getter 读取 npc.stats（非手动同步）
    Object.defineProperty(npc, 'relationship', {
        get: function(){
            var _r = {};
            Object.defineProperties(_r, {
                trust:      { get:function(){return npc.stats.trust;},      enumerable:true },
                dependence: { get:function(){return npc.stats.dependence;}, enumerable:true },
                jealousy:   { value:10, enumerable:true },
                distance:   { value:30, enumerable:true },
                resentment: { value:5,  enumerable:true }
            });
            return _r;
        },
        enumerable: true, configurable: true
    });
    Object.defineProperty(npc, 'mental', {
        get: function(){
            var _m = {};
            Object.defineProperties(_m, {
                stress:     { get:function(){return npc.stats.stress;},     enumerable:true },
                confidence: { get:function(){return npc.stats.confidence;}, enumerable:true },
                anxiety:    { value:25, enumerable:true },
                jealousy:   { value:10, enumerable:true },
                dependence: { value:15, enumerable:true },
                burnout:    { value:10, enumerable:true }
            });
            return _m;
        },
        enumerable: true, configurable: true
    });
    Object.defineProperty(npc, 'hiddenTraits', {
        get: function(){
            var _h = {};
            Object.defineProperties(_h, {
                possessive:   { get:function(){return npc.stats.possessive;},   enumerable:true },
                inferiority:  { get:function(){return npc.stats.inferiority;},  enumerable:true },
                paranoid:     { get:function(){return npc.stats.paranoid;},     enumerable:true },
                peoplePleaser:{ get:function(){return npc.stats.peoplePleaser;},enumerable:true },
                manipulative: { value:0, enumerable:true }
            });
            return _h;
        },
        enumerable: true, configurable: true
    });
    // Phase 5: AI人格参数（由AIStabilizer统一管理）
    if(typeof AIStabilizer !== 'undefined' && AIStabilizer.ensurePersonality){
        AIStabilizer.ensurePersonality(npc);
    } else if(!npc.personality){
        // 降级：内置默认人格（10维）
        npc.personality = {
            introvert: 30, aggressive: 30, dependent: 30, jealous: 30, ambitious: 30,
            empathy: 30, paranoid: 30, dominant: 30, emotional: 30, loyal: 30
        };
    }
    // 类型守卫：确保始终返回对象（防御意外类型污染）
    if(typeof npc !== 'object' || npc === null){
        console.error('[TF4] createNpcState 返回类型异常，回退到空对象:', typeof npc);
        return {};
    }
    return npc;
}
// ===== gameState =====
let gameState={player:{identityType:'',masterName:'',playerAttributes:{},playerFocus:{career:50,romance:30,friendship:40,survival:60},trackConfig:null,masterNpcId:null,primaryTarget:null,selectedClassmate:null,learnedSkills:[],fansiteTargetType:'general',chatHistory:{},staffRelations:{},fansiteRelations:{},observerRelations:{},temporaryDislike:{}},world:{date:new Date(2026,4,24),globalRisk:12,globalHeat:18,currentPhaseIndex:0,phaseJustChanged:false,triggeredEvents:[],roundCount:1,infiltrationCooldown:0,gameEnded:false,worldState:{...DEFAULT_WORLD_STATE},companyState:{...DEFAULT_COMPANY_STATE},groupAtmosphere:{...DEFAULT_GROUP_ATMOSPHERE},pendingEvents:[],roomPairs:[]},social:{npcs:[],gossipLog:[],customCPs:[],socialState:{...DEFAULT_SOCIAL_STATE}},ai:{isAiMode:false,aiConfigured:false,aiRetryCount:0,aiDirector:{...DEFAULT_AI_DIRECTOR}},ui:{currentScene:'序章',selectedOptions:[],roundChanges:[],_cpResult:null,_roundModalShown:false},eventLog:[],memorySummaries:[]};
function rebridgeGameState(){const _map={identityType:'player',masterName:'player',playerAttributes:'player',playerFocus:'player',trackConfig:'player',masterNpcId:'player',primaryTarget:'player',selectedClassmate:'player',learnedSkills:'player',fansiteTargetType:'player',chatHistory:'player',staffRelations:'player',fansiteRelations:'player',observerRelations:'player',temporaryDislike:'player',globalRisk:'world',globalHeat:'world',date:'world',currentPhaseIndex:'world',phaseJustChanged:'world',triggeredEvents:'world',roundCount:'world',infiltrationCooldown:'world',gameEnded:'world',worldState:'world',companyState:'world',groupAtmosphere:'world',pendingEvents:'world',roomPairs:'world',npcs:'social',gossipLog:'social',customCPs:'social',socialState:'social',isAiMode:'ai',aiConfigured:'ai',aiRetryCount:'ai',aiDirector:'ai',currentScene:'ui',selectedOptions:'ui',roundChanges:'ui',_cpResult:'ui',_roundModalShown:'ui'};for(const[k,g]of Object.entries(_map)){if(Object.getOwnPropertyDescriptor(gameState,k)&&Object.getOwnPropertyDescriptor(gameState,k).get)continue;Object.defineProperty(gameState,k,{get(){return gameState[g][k];},set(v){gameState[g][k]=v;},enumerable:true,configurable:true});}gameState.toJSON=function(){const o={};for(const k in _map){o[k]=gameState[_map[k]][k];}o.eventLog=this.eventLog;o.memorySummaries=this.memorySummaries;return o;};}
rebridgeGameState();
function escapeHtml(str){if(str===null||str===undefined)return '';return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function escapeAttr(str){if(str===null||str===undefined)return '';return escapeHtml(String(str)).replace(/`/g,'&#96;').replace(/\n/g,' ');}
function textToHtml(str){if(str===null||str===undefined)return '';return escapeHtml(String(str)).replace(/\r\n|\r|\n/g,'<br>');}
// === XSS 防护：安全的 innerHTML 赋值 ===
var _SAFE_TAG_RE = /<(?!\/?(div|span|strong|small|button|br|table|tr|td|th|h3|h4|select|option|input|label|ul|ol|li|a|img|i|b|em|p|hr|pre|code)\b)[^>]*>/gi;
var _EVENT_ATTR_RE = /\s+on\w+\s*=\s*["'][^"']*["']/gi;
var _JS_URL_RE = /(?:href|src|action)\s*=\s*["']\s*javascript:/gi;
var _SCRIPT_RE = /<script[\s\S]*?<\/script>/gi;
var _IFRAME_RE = /<iframe[\s\S]*?<\/iframe>/gi;
function safeSetHTML(el, html){
    if(!el || typeof html !== 'string') return;
    var cleaned = html;
    // 1. 移除危险标签
    cleaned = cleaned.replace(_SCRIPT_RE, '');
    cleaned = cleaned.replace(_IFRAME_RE, '');
    // 2. 移除事件处理器
    cleaned = cleaned.replace(_EVENT_ATTR_RE, '');
    // 3. 移除 javascript: URL
    cleaned = cleaned.replace(_JS_URL_RE, function(m){ return m.replace(/javascript:/gi, 'blocked:'); });
    // 4. 检测非白名单标签 → 降级为 textContent
    if(_SAFE_TAG_RE.test(cleaned)){
        console.warn('[safeSetHTML] 非白名单标签被拦截，降级为 textContent');
        el.textContent = cleaned.replace(/<[^>]*>/g, '');
        return;
    }
    el.innerHTML = cleaned;
}
function showToast(m,d=2200){const c=document.getElementById('toast-container');const t=document.createElement('div');t.className='toast';t.textContent='💫'+m;c.appendChild(t);setTimeout(()=>t.remove(),d);}
function getRandomItem(a){return a[Math.floor(Math.random()*a.length)];}
function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
function getCurrentPhase(){for(let i=TIMELINE_PHASES.length-1;i>=0;i--){if(gameState.date>=new Date(TIMELINE_PHASES[i].startDate))return i;}return 0;}
function getPhaseProgress(){const phase=TIMELINE_PHASES[gameState.currentPhaseIndex];const start=new Date(phase.startDate);const end=new Date(phase.endDate);return phase.progressRange[0]+Math.max(0,Math.min(1,(gameState.date-start)/(end-start)))*(phase.progressRange[1]-phase.progressRange[0]);}
function getDayAdvance(){const phase=TIMELINE_PHASES[gameState.currentPhaseIndex];let adv=phase.daySpan[0]+Math.random()*(phase.daySpan[1]-phase.daySpan[0]);if(gameState.globalRisk>=50&&!phase.slowMotion)adv*=0.6;return adv;}
function addTempDislike(npcId,amt=5){if(!gameState.temporaryDislike[npcId])gameState.temporaryDislike[npcId]=0;gameState.temporaryDislike[npcId]=clamp(gameState.temporaryDislike[npcId]+amt,0,50);}
function getTempDislike(npcId){return gameState.temporaryDislike[npcId]||0;}
function safeParseAIJson(text){const m=text.match(/\|\|\|([\s\S]*?)\|\|\|/);if(m){try{return JSON.parse(m[1].trim());}catch(e){}}return null;}
function stripAIJson(text){return (text||'').replace(/\|\|\|[\s\S]*?\|\|\|/g,'').replace(/[A-Za-z]{3,}/g,'').replace(/[{}[\]":,\d]+/g,'').replace(/\n{3,}/g,'\n\n').trim();}
function updateAllAges(){const today=gameState.date;ORIGINAL_TRAINEES.forEach(t=>{const birth=new Date(t.birthday);let age=today.getFullYear()-birth.getFullYear();const mDiff=today.getMonth()-birth.getMonth();if(mDiff<0||(mDiff===0&&today.getDate()<birth.getDate()))age--;t.age=age;});if(gameState.npcs){gameState.npcs.forEach(n=>{const o=ORIGINAL_TRAINEES.find(t=>t.id===n.id);if(o)n.age=o.age;});}}
function updateDerivedWorldState(riskMod,heatMod){
    riskMod=riskMod||0; heatMod=heatMod||0;
    var c=gameState.companyState, s=gameState.socialState;
    // [优化4+5] 派生值通过 getDerivedWorldState() 实时计算（内部缓存）
    // 仅处理非公式型副作用
    if(heatMod>7){ s.hotSearch.unshift('#'+TIMELINE_PHASES[gameState.currentPhaseIndex].name+'热搜#'); }
    if(s.hotSearch.length>5){ s.hotSearch.length=5; }
    if(riskMod>5){ c.controversyLevel=clamp((c.controversyLevel||40)-2,0,100); c.strictness=clamp((c.strictness||35)+1,0,100); }
    if(heatMod>5){ c.cpMarketing=clamp(c.cpMarketing+2,0,100); c.favoritism=clamp((c.favoritism||30)+1,0,100); }
    if(Math.random()<0.12){ var notice='#公司内部'+(Date.now()%1000)+'#'; if(!s.hotSearch.includes(notice)) s.hotSearch.unshift(notice); }
    gameState.groupAtmosphere.harmony=clamp(gameState.groupAtmosphere.harmony-riskMod*0.25+heatMod*0.1,0,100);
    gameState.groupAtmosphere.pressure=clamp(gameState.groupAtmosphere.pressure+riskMod*0.3+heatMod*0.2,0,100);
    if(gameState.groupAtmosphere.pressure>70){ gameState.groupAtmosphere.coldWar=clamp(gameState.groupAtmosphere.coldWar+1,0,100); }
    var derived = (typeof StatSystem!=='undefined') ? StatSystem.getDerivedWorldState() : {};
    return { worldState:derived, companyState:c, socialState:s };
}
function checkBirthdayEvents(){const today=gameState.date;const m=today.getMonth()+1;const d=today.getDate();const ev=[];gameState.npcs.forEach(n=>{const birth=new Date(n.birthday);if(birth.getMonth()+1===m&&birth.getDate()===d){ev.push({type:'birthday',npc:n,text:`🎂今天是${n.emoji}${n.name}的生日！他今年${n.age}岁了。`});}});return ev;}
function checkPhaseTransition(){const ni=getCurrentPhase();if(ni!==gameState.currentPhaseIndex){const op=TIMELINE_PHASES[gameState.currentPhaseIndex];const np=TIMELINE_PHASES[ni];gameState.currentPhaseIndex=ni;gameState.phaseJustChanged=true;const notif=document.getElementById('phase-notification');notif.classList.remove('hidden');notif.textContent=`✨阶段转换！${op.emoji}${op.name}→${np.emoji}${np.name}`;setTimeout(()=>notif.classList.add('hidden'),5000);if(np.intenseMode){gameState.globalRisk=clamp(gameState.globalRisk+15,0,100);gameState.globalHeat=clamp(gameState.globalHeat+20,0,100);}return true;}return false;}
function checkSpecialEvents(){const phase=TIMELINE_PHASES[gameState.currentPhaseIndex];const ds=gameState.date.toISOString().slice(0,10);const trig=[];if(phase.specialEvents.includes('birthday_yangbowen')&&ds>='2026-06-01'&&ds<='2026-06-03'&&!gameState.triggeredEvents.includes('birthday_yangbowen')){trig.push({text:'🎂杨博文🐑生日！公司准备了特别企划！'});gameState.triggeredEvents.push('birthday_yangbowen');}if(phase.specialEvents.includes('birthday_yanghanbo')&&ds>='2026-06-08'&&ds<='2026-06-10'&&!gameState.triggeredEvents.includes('birthday_yanghanbo')){trig.push({text:'🎂杨涵博🍔生日！粉丝后援会集资应援大屏上线！'});gameState.triggeredEvents.push('birthday_yanghanbo');}const be=checkBirthdayEvents();be.forEach(b=>{const eid=`birthday_${b.npc.name}_${gameState.date.getFullYear()}`;if(!gameState.triggeredEvents.includes(eid)){trig.push({text:b.text+' 🎉公司发布了生日特别物料！'});gameState.triggeredEvents.push(eid);}});return trig;}
function checkGameEnd(){if(gameState.date>=new Date('2027-08-31')&&!gameState.gameEnded){gameState.gameEnded=true;return true;}return false;}
function assignRandomRoomsSilent(npcs){const shuffled=[...npcs].sort(()=>Math.random()-0.5);shuffled.forEach(n=>n.room=null);const pairs=[];for(let i=0;i<shuffled.length-1;i+=2){if(i+1<shuffled.length){shuffled[i].room=shuffled[i+1].name;shuffled[i+1].room=shuffled[i].name;pairs.push({a:shuffled[i],b:shuffled[i+1]});}}if(gameState.npcs){gameState.npcs.forEach(n=>{const match=shuffled.find(s=>s.id===n.id);if(match)n.room=match.room;});}return pairs;}
function getSafeEventPool(phase){if(typeof EVENT_TEMPLATES!=="undefined"&&EVENT_TEMPLATES){const pool=EVENT_TEMPLATES[phase?.eventPool]||EVENT_TEMPLATES.daily||EVENT_TEMPLATES.default;if(Array.isArray(pool)&&pool.length>0)return pool;}return [{text:"你继续投入训练，日常又继续向前推进。"}];}
function getSafeNarrative(phase,textOverride){if(textOverride)return textOverride;const pool=getSafeEventPool(phase);const item=getRandomItem(pool);return item?.text||"你继续投入训练，日常又继续向前推进。";}
function extractMentionedNpcs(aiText,fallbackNpcs){const mentioned=[];gameState.npcs.forEach(n=>{if(aiText.includes(n.name))mentioned.push(n);});if(mentioned.length<2)return fallbackNpcs.slice(0,3);return mentioned.slice(0,4);}
// ModalManager + openModal/closeModal → js/modal-manager.js
// 存档系统 (SAVE_KEY_PREFIX, save/load/reset/autoSave) → js/save-manager.js

// ===== GSM 初始化（在 DOM 就绪后激活） =====
document.addEventListener('DOMContentLoaded', function(){
    if(typeof GSM !== 'undefined' && typeof initGSM === 'function'){
        setTimeout(function(){ initGSM(); }, 0);
    }
});
