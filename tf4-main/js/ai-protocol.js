// === js/ai-protocol.js — 协议化 AI 引擎 ===
// AI 不再直接修改 gameState。AI 输出结构化 JSON → 校验 → applyEffects → 渲染
// 依赖：core.js (gameState, clamp, getRandomItem), state-manager.js (GSM), ai-safety.js

const AIProtocol = (function(){
    'use strict';

    // ============================================================
    // 1. EFFECT 白名单 — AI 只能请求这些 effect 类型
    // ============================================================
    var EFFECT_WHITELIST = {
        // NPC 关系
        'npc.friend':     { min: -8,  max: 8,   type: 'number', category: 'npc', desc: '好感值变化' },
        'npc.vinegar':    { min: -5,  max: 8,   type: 'number', category: 'npc', desc: '醋意值变化' },
        'npc.love':       { min: 0,   max: 5,   type: 'number', category: 'npc', desc: '恋爱值变化' },
        'npc.status':     { type: 'enum', values: ['稳健','微内耗','上升期','内耗','紧绷'], category: 'npc', desc: 'NPC情绪状态' },
        'npc.popularity': { min: -5,  max: 5,   type: 'number', category: 'npc', desc: '人气变化' },
        'npc.trust':      { min: -3,  max: 5,   type: 'number', category: 'npc', desc: '信任值变化' },
        'npc.stress':     { min: -5,  max: 8,   type: 'number', category: 'npc', desc: '压力值变化' },
        'npc.confidence': { min: -5,  max: 5,   type: 'number', category: 'npc', desc: '自信值变化' },

        // 世界
        'world.risk':     { min: -5,  max: 10,  type: 'number', category: 'world', desc: '全局风险' },
        'world.heat':     { min: -5,  max: 10,  type: 'number', category: 'world', desc: '全局热度' },
        'world.tension':  { min: -3,  max: 5,   type: 'number', category: 'world', desc: '氛围紧张度' },
        'world.atmosphere':{min: -5,  max: 5,   type: 'number', category: 'world', desc: '氛围值' },
        'world.cpTrend':  { min: -5,  max: 8,   type: 'number', category: 'world', desc: 'CP趋势' },

        // 玩家
        'player.attr':    { min: -3,  max: 5,   type: 'number', category: 'player', desc: '玩家属性变化' },

        // 纯叙事（无数值影响）
        'narrative.flag': { type: 'flag', category: 'narrative', desc: '叙事标记' },
        'narrative.gossip':{type: 'gossip', category: 'narrative', desc: '产生八卦记录' }
    };

    // ============================================================
    // 2. AI 响应 JSON Schema
    // ============================================================
    var RESPONSE_SCHEMA = {
        required: ['scene', 'effects'],
        optional: ['emotion', 'dialogue'],
        scene: {
            required: ['narrative'],
            optional: ['mood', 'location', 'timeOfDay'],
            narrative: { type: 'string', minLen: 50, maxLen: 1200 },
            mood:      { type: 'string', maxLen: 20 },
            location:  { type: 'string', maxLen: 30 },
            timeOfDay: { type: 'string', maxLen: 10 }
        },
        emotion: {
            optional_all: true,
            primary:   { type: 'string', maxLen: 20 },
            intensity: { type: 'number', min: 0, max: 1 },
            npcMoods:  { type: 'object' }
        },
        dialogue: {
            type: 'array',
            maxItems: 6,
            itemSchema: {
                speaker: { type: 'string', required: true },
                text:    { type: 'string', required: true, maxLen: 200 },
                tone:    { type: 'string', maxLen: 20 }
            }
        },
        effects: {
            type: 'array',
            minItems: 0,
            maxItems: 8
        }
    };

    // ============================================================
    // 3. SCENE DSL — 叙事场景的标准化结构
    // ============================================================
    // AI 输出的 scene 对象映射到以下 DSL：
    //
    // {
    //   narrative: "400-600字叙事文本...",  // 唯一渲染给玩家的内容
    //   mood: "温馨|紧张|伤感|热血|日常|暧昧|冲突",
    //   location: "练习室|宿舍|天台|食堂|录音棚|舞台|校门口|公司走廊",
    //   timeOfDay: "清晨|上午|午后|傍晚|深夜"
    // }

    // ============================================================
    // 4. 校验器：validateSceneResponse()
    // ============================================================

    /** 主校验入口 — 返回 { valid, errors, sanitized } */
    function validateSceneResponse(raw, context){
        context = context || {};
        var errors = [];
        var result = { valid: true, errors: errors, sanitized: null, fallbackReason: null };

        // ---- 0. 基础类型检查 ----
        if(!raw || typeof raw !== 'object'){
            errors.push('AI_RESPONSE_NOT_OBJECT');
            result.fallbackReason = 'AI返回非JSON对象';
            result.valid = false;
            return result;
        }

        // ---- 1. 必填字段 ----
        var requiredTop = RESPONSE_SCHEMA.required;
        for(var i = 0; i < requiredTop.length; i++){
            if(!(requiredTop[i] in raw)){
                errors.push('MISSING_REQUIRED:' + requiredTop[i]);
            }
        }
        if(!raw.scene || typeof raw.scene !== 'object'){
            errors.push('SCENE_NOT_OBJECT');
            result.valid = false;
            result.fallbackReason = 'scene字段缺失或格式错误';
            return result;
        }
        if(typeof raw.scene.narrative !== 'string' || raw.scene.narrative.length < 20){
            errors.push('NARRATIVE_TOO_SHORT_OR_MISSING');
            result.valid = false;
            result.fallbackReason = '叙事文本过短或缺失';
            return result;
        }

        // ---- 2. 叙事长度截断 ----
        var narrative = raw.scene.narrative;
        if(narrative.length > 1200){
            narrative = narrative.slice(0, 1200) + '\n[截断]';
            errors.push('NARRATIVE_TRUNCATED');
        }
        // 剥离 HTML/script
        narrative = narrative.replace(/<script[\s\S]*?<\/script>/gi, '');
        narrative = narrative.replace(/<(?!\/?br\b)[^>]*>/gi, '');

        // ---- 3. 校验 effects 数组 ----
        var effects = [];
        if(Array.isArray(raw.effects)){
            if(raw.effects.length > 8){
                errors.push('EFFECTS_TOO_MANY:' + raw.effects.length);
                raw.effects = raw.effects.slice(0, 8);
            }
            for(var e = 0; e < raw.effects.length; e++){
                var eff = raw.effects[e];
                var check = _validateEffect(eff, context);
                if(check.valid){
                    effects.push(check.sanitized);
                } else {
                    errors.push('EFFECT_INVALID[' + e + ']:' + check.reason);
                }
            }
        } else {
            errors.push('EFFECTS_NOT_ARRAY');
        }

        // ---- 4. 校验 dialogue ----
        var dialogue = null;
        if(Array.isArray(raw.dialogue) && raw.dialogue.length <= 6){
            dialogue = raw.dialogue.filter(function(d){
                return d && typeof d.speaker === 'string' && typeof d.text === 'string';
            });
            if(dialogue.length === 0) dialogue = null;
        }

        // ---- 5. 校验 emotion ----
        var emotion = null;
        if(raw.emotion && typeof raw.emotion === 'object'){
            emotion = {
                primary:   String(raw.emotion.primary || '').slice(0, 20) || null,
                intensity: Math.max(0, Math.min(1, Number(raw.emotion.intensity) || 0.5)),
                npcMoods:  (raw.emotion.npcMoods && typeof raw.emotion.npcMoods === 'object') ? raw.emotion.npcMoods : null
            };
        }

        // ---- 6. 构建净化后的响应 ----
        var sanitized = {
            scene: {
                narrative: narrative,
                mood:      String(raw.scene.mood || '').slice(0, 20) || '日常',
                location:  String(raw.scene.location || '').slice(0, 30) || '训练基地',
                timeOfDay: String(raw.scene.timeOfDay || '').slice(0, 10) || ''
            },
            effects: effects,
            emotion: emotion,
            dialogue: dialogue
        };

        result.sanitized = sanitized;
        if(errors.length > 0){
            // 有错误但叙事文本仍可用 → 标记为 degraded
            result.valid = (narrative.length >= 20);
            result.degraded = true;
        }
        return result;
    }

    /** 校验单个 effect */
    function _validateEffect(eff, context){
        if(!eff || typeof eff !== 'object'){
            return { valid: false, reason: 'NOT_OBJECT' };
        }
        var type = eff.type;
        if(!type || !(type in EFFECT_WHITELIST)){
            return { valid: false, reason: 'UNKNOWN_TYPE:' + type };
        }
        var rule = EFFECT_WHITELIST[type];

        // flag / gossip 类型：不需要数值校验
        if(rule.type === 'flag'){
            return { valid: true, sanitized: { type: type, flag: String(eff.flag || '').slice(0, 50), reason: String(eff.reason || '').slice(0, 100) } };
        }
        if(rule.type === 'gossip'){
            return { valid: true, sanitized: { type: type, title: String(eff.title || '').slice(0, 50), content: String(eff.content || '').slice(0, 200), reason: String(eff.reason || '').slice(0, 100) } };
        }

        // enum 类型：校验 value 是否在允许列表中
        if(rule.type === 'enum'){
            if(rule.values.indexOf(eff.value) === -1){
                return { valid: false, reason: 'INVALID_ENUM_VALUE:' + eff.value + ' for ' + type };
            }
            return {
                valid: true,
                sanitized: {
                    type: type,
                    target: _resolveTarget(eff.target, context, type),
                    value: eff.value,
                    reason: String(eff.reason || '').slice(0, 100)
                }
            };
        }

        // number 类型：校验 delta 范围
        var delta = Number(eff.delta);
        if(isNaN(delta)){
            return { valid: false, reason: 'DELTA_NOT_NUMBER' };
        }
        if(delta < rule.min || delta > rule.max){
            delta = Math.max(rule.min, Math.min(rule.max, delta));
        }

        return {
            valid: true,
            sanitized: {
                type: type,
                target: _resolveTarget(eff.target, context, type),
                delta: delta,
                reason: String(eff.reason || '').slice(0, 100)
            }
        };
    }

    /** 解析 target：支持 NPC 名称 → ID 映射 */
    function _resolveTarget(target, context, type){
        if(!target) return null;
        // 如果是数字 ID，直接返回
        if(typeof target === 'number') return target;
        // 按名称查找 NPC
        var name = String(target);
        if(gameState && gameState.npcs){
            var npc = gameState.npcs.find(function(n){ return n.name === name; });
            if(npc) return npc.id;
        }
        // 世界/玩家类 effect 不需要 target
        if(type && (type.startsWith('world.') || type.startsWith('player.'))) return null;
        return name; // fallback: 返回名称
    }

    // ============================================================
    // 5. applyEffects() — 受控的状态应用
    // ============================================================

    /**
     * 安全应用 effect 列表到 gameState
     * @param {Array} effects — 已经过校验的 effect 数组
     * @param {string} source — 来源标签
     * @returns {object} { applied: number, rejected: number, log: [] }
     */
    function applyEffects(effects, source){
        source = source || 'aiProtocol';
        if(!effects || !Array.isArray(effects)) return { applied: 0, rejected: 0, log: [] };

        var log = [];
        var applied = 0;
        var rejected = 0;

        if(typeof GSM !== 'undefined' && GSM.inTransaction && GSM.inTransaction()){
            // 已在事务中，直接应用
        }

        effects.forEach(function(eff, idx){
            try {
                var result = _applySingleEffect(eff, source);
                if(result.ok){ applied++; } else { rejected++; }
                log.push(result);
            } catch(e){
                rejected++;
                log.push({ ok: false, idx: idx, error: e.message });
            }
        });

        return { applied: applied, rejected: rejected, log: log };
    }

    function _applySingleEffect(eff, source){
        var type = eff.type;
        var parts = type.split('.');
        var category = parts[0];
        var prop = parts[1];

        // ---- NPC 类 effect ----
        if(category === 'npc'){
            var npcId = eff.target;
            if(!npcId || !gameState || !gameState.npcs){
                return { ok: false, reason: 'NPC_NOT_FOUND', type: type };
            }
            var npc = gameState.npcs.find(function(n){ return n.id === npcId; });
            if(!npc){
                return { ok: false, reason: 'NPC_NOT_FOUND:' + npcId, type: type };
            }

            switch(prop){
                case 'friend':
                    StatSystem.modNpc(npc, 'friend', eff.delta, {source:source,type:'ai_effect',reason:'AI协议效果',system:'ai-protocol'});
                    if(typeof GSM !== 'undefined') GSM.setNpcProp(npc.id, 'friend', npc.stats.friend, npc.stats.friend - eff.delta, source);
                    return { ok: true, type: type, npc: npc.name, delta: eff.delta };

                case 'vinegar':
                    StatSystem.modNpc(npc, 'vinegar', eff.delta, {source:source,type:'ai_effect',reason:'AI协议效果',system:'ai-protocol'});
                    if(typeof GSM !== 'undefined') GSM.setNpcProp(npc.id, 'vinegar', npc.stats.vinegar, npc.stats.vinegar - eff.delta, source);
                    return { ok: true, type: type, npc: npc.name, delta: eff.delta };

                case 'love':
                    StatSystem.modNpc(npc, 'love', eff.delta, {source:source,type:'ai_effect',reason:'AI协议效果',system:'ai-protocol'});
                    if(typeof GSM !== 'undefined') GSM.setNpcProp(npc.id, 'love', npc.stats.love, npc.stats.love - eff.delta, source);
                    return { ok: true, type: type, npc: npc.name, delta: eff.delta };

                case 'status':
                    npc.status = eff.value;
                    if(typeof GSM !== 'undefined') GSM.setNpcProp(npc.id, 'status', eff.value, null, source);
                    return { ok: true, type: type, npc: npc.name, value: eff.value };

                case 'popularity':
                    StatSystem.modNpc(npc, 'popularity', eff.delta, {source:source,type:'ai_effect',reason:'AI协议效果',system:'ai-protocol'});
                    if(typeof GSM !== 'undefined') GSM.setNpcProp(npc.id, 'popularity', npc.stats.popularity, npc.stats.popularity - eff.delta, source);
                    return { ok: true, type: type, npc: npc.name, delta: eff.delta };

                case 'trust':
                    StatSystem.modNpc(npc, 'trust', eff.delta, {source:source,type:'ai_effect',reason:'AI协议效果',system:'ai-protocol'});
                    return { ok: true, type: type, npc: npc.name, delta: eff.delta };

                case 'stress':
                    StatSystem.modNpc(npc, 'stress', eff.delta, {source:source,type:'ai_effect',reason:'AI协议效果',system:'ai-protocol'});
                    return { ok: true, type: type, npc: npc.name, delta: eff.delta };

                case 'confidence':
                    StatSystem.modNpc(npc, 'confidence', eff.delta, {source:source,type:'ai_effect',reason:'AI协议效果',system:'ai-protocol'});
                    return { ok: true, type: type, npc: npc.name, delta: eff.delta };

                default:
                    return { ok: false, reason: 'UNKNOWN_NPC_PROP:' + prop, type: type };
            }
        }

        // ---- World 类 effect ----
        if(category === 'world'){
            switch(prop){
                case 'risk':
                    gameState.globalRisk = clamp((gameState.globalRisk || 0) + eff.delta, 0, 100);
                    if(typeof GSM !== 'undefined') GSM.setWorldProp('globalRisk', gameState.globalRisk, gameState.globalRisk - eff.delta, source);
                    return { ok: true, type: type, delta: eff.delta };

                case 'heat':
                    gameState.globalHeat = clamp((gameState.globalHeat || 0) + eff.delta, 0, 100);
                    if(typeof GSM !== 'undefined') GSM.setWorldProp('globalHeat', gameState.globalHeat, gameState.globalHeat - eff.delta, source);
                    return { ok: true, type: type, delta: eff.delta };

                case 'tension':
                case 'atmosphere':
                case 'cpTrend':
                    // [修复3+4] 派生世界状态只读，AI协议不再写入
                    return { ok: true, type: type, delta: eff.delta, note: 'derived_readonly' };

                default:
                    return { ok: false, reason: 'UNKNOWN_WORLD_PROP:' + prop, type: type };
            }
        }

        // ---- Player 类 effect ----
        if(category === 'player' && prop === 'attr'){
            if(eff.attrName && gameState.playerAttributes && (eff.attrName in gameState.playerAttributes)){
                var oldVal = gameState.playerAttributes[eff.attrName] || 0;
                gameState.playerAttributes[eff.attrName] = clamp(oldVal + eff.delta, 0, 100);
                if(typeof GSM !== 'undefined') GSM.setPlayerAttr(eff.attrName, gameState.playerAttributes[eff.attrName], oldVal, source);
                return { ok: true, type: type, attr: eff.attrName, delta: eff.delta };
            }
            return { ok: false, reason: 'UNKNOWN_PLAYER_ATTR', type: type };
        }

        // ---- Narrative 类 effect ----
        if(category === 'narrative'){
            if(prop === 'flag'){
                // 叙事标记：记录到 eventLog 但不变更数值
                return { ok: true, type: type, flag: eff.flag };
            }
            if(prop === 'gossip'){
                if(typeof addGossip === 'function' && eff.title && eff.content){
                    addGossip(eff.title, eff.content, 'AI叙事', []);
                }
                return { ok: true, type: type, gossip: eff.title };
            }
            return { ok: false, reason: 'UNKNOWN_NARRATIVE_PROP', type: type };
        }

        return { ok: false, reason: 'UNKNOWN_CATEGORY:' + category, type: type };
    }

    // ============================================================
    // 6. safeEffectPipeline() — 完整安全管线
    // ============================================================

    /**
     * 解析 → 校验 → 应用 → 渲染 的完整管线
     * @param {string} rawText — AI 原始返回文本
     * @param {object} context — { phase, round, identityType, availableActions }
     * @returns {object} { success, narrative, effectsLog, degraded }
     */
    function safeEffectPipeline(rawText, context){
        context = context || {};
        var result = {
            success: false,
            narrative: '',
            effectsLog: null,
            emotion: null,
            dialogue: null,
            degraded: false,
            errors: []
        };

        // Step 1: 提取 JSON 块
        var jsonBlock = _extractJsonBlock(rawText);
        if(!jsonBlock){
            // 尝试作为纯 JSON 解析
            try {
                jsonBlock = JSON.parse(rawText);
            } catch(e2){
                result.errors.push('NO_JSON_FOUND');
                result.narrative = _fallbackNarrative(context);
                result.degraded = true;
                return result;
            }
        }

        // Step 2: 校验
        var validation = validateSceneResponse(jsonBlock, context);
        result.errors = validation.errors || [];

        if(!validation.valid && !validation.sanitized){
            result.narrative = _fallbackNarrative(context);
            result.degraded = true;
            return result;
        }

        // Step 3: 应用 effects
        var sanitized = validation.sanitized;
        if(sanitized.effects && sanitized.effects.length > 0){
            result.effectsLog = applyEffects(sanitized.effects, 'aiProtocol');
        }

        // Step 4: 提取叙事文本
        result.narrative = sanitized.scene.narrative;
        result.emotion = sanitized.emotion;
        result.dialogue = sanitized.dialogue;
        result.degraded = validation.degraded || false;
        result.success = true;

        return result;
    }

    /** 从 AI 文本中提取 JSON 块（兼容新旧格式） */
    function _extractJsonBlock(text){
        if(!text) return null;
        // 新格式：```json { ... } ```
        var m = text.match(/```json\s*([\s\S]*?)\s*```/);
        if(m){
            try { return JSON.parse(m[1]); } catch(e){}
        }
        // 旧格式：|||{...}|||
        m = text.match(/\|\|\|\s*(\{[\s\S]*?\})\s*\|\|\|/);
        if(m){
            try { return JSON.parse(m[1]); } catch(e){}
        }
        // 裸 JSON
        m = text.match(/\{[\s\S]*"scene"[\s\S]*"effects"[\s\S]*\}/);
        if(m){
            try { return JSON.parse(m[0]); } catch(e){}
        }
        return null;
    }

    // ============================================================
    // 7. FALLBACK 系统 — AI 失败时的安全叙事
    // ============================================================

    var FALLBACK_NARRATIVES = [
        { narrative: '日常训练继续推进。练习室里回荡着音乐声，每个人都专注在自己的弱项上。窗外的天色渐暗，但训练室的灯还亮着。', mood: '日常', effects: [] },
        { narrative: '走廊里传来脚步声。几个练习生刚从食堂回来，低声讨论着明天的课程安排。平凡的一天就这样过去，但每个人都在为梦想努力着。', mood: '日常', effects: [] },
        { narrative: '录音棚里的空调嗡嗡作响。你看到有人在反复练习同一段旋律，直到每一个音符都完美为止。这种专注让人动容。', mood: '日常', effects: [] },
        { narrative: '排练结束后，练习室里只剩下零星的喘息声。有人默默收拾着器材，有人坐在角落翻看手机。新的舞台日期越来越近，空气中弥漫着若有若无的紧张。', mood: '紧张', effects: [] },
        { narrative: '休息时间，几个人围坐在一起分享零食。笑声偶尔传出，短暂的放松让紧绷的神经稍微松弛了一些。', mood: '温馨', effects: [] },
        { narrative: '舞蹈老师今天格外严厉，一整节课下来几乎没有人敢松懈。但你知道，这种严格正是为了让他们在舞台上绽放光芒。', mood: '紧张', effects: [] }
    ];

    function _fallbackNarrative(context){
        var item = FALLBACK_NARRATIVES[Math.floor(Math.random() * FALLBACK_NARRATIVES.length)];
        return item.narrative;
    }

    // ============================================================
    // 8. PROMPT 结构 — 告知 AI 新的输出格式
    // ============================================================

    var PROTOCOL_OUTPUT_FORMAT = [
        '',
        '<output_format>',
        '你必须严格按照以下JSON格式输出，放在```json代码块中：',
        '',
        '```json',
        '{',
        '  "scene": {',
        '    "narrative": "400-600字的叙事文本。以玩家视角。只能出现上述15位练习生。",',
        '    "mood": "温馨|紧张|伤感|热血|日常|暧昧|冲突",',
        '    "location": "练习室|宿舍|天台|食堂|录音棚|舞台|校门口|公司走廊",',
        '    "timeOfDay": "清晨|上午|午后|傍晚|深夜"',
        '  },',
        '  "emotion": {',
        '    "primary": "主要情绪",',
        '    "intensity": 0.7,',
        '    "npcMoods": {"NPC名称": "情绪"}',
        '  },',
        '  "dialogue": [',
        '    {"speaker": "NPC名称", "text": "对话内容", "tone": "语气"}',
        '  ],',
        '  "effects": [',
        '    {"type": "npc.friend", "target": "NPC名称", "delta": 3, "reason": "互动原因"},',
        '    {"type": "npc.vinegar", "target": "NPC名称", "delta": 2, "reason": "原因"},',
        '    {"type": "npc.status", "target": "NPC名称", "value": "内耗", "reason": "原因"},',
        '    {"type": "world.risk", "delta": 2, "reason": "风险事件"},',
        '    {"type": "world.heat", "delta": 3, "reason": "热度事件"},',
        '    {"type": "narrative.flag", "flag": "事件标记"}',
        '  ]',
        '}',
        '```',
        '',
        '【effect类型白名单】',
        '数值型(需delta): npc.friend(-8~+8), npc.vinegar(-5~+8), npc.love(0~+5), npc.popularity(-5~+5), npc.trust(-3~+5), npc.stress(-5~+8), npc.confidence(-5~+5)',
        '数值型(需delta): world.risk(-5~+10), world.heat(-5~+10), world.tension(-3~+5), world.atmosphere(-5~+5), world.cpTrend(-5~+8)',
        '数值型(需delta+attrName): player.attr(-3~+5)',
        '枚举型(需value): npc.status(稳健|微内耗|上升期|内耗|紧绷)',
        '叙事型(无delta): narrative.flag, narrative.gossip',
        '',
        '【重要】effects数组只能包含以上类型。delta必须在指定范围内。target必须是15人名单中的名字。',
        '只输出JSON，不要任何额外文字。',
        '</output_format>'
    ].join('\n');

    // ============================================================
    // 9. AI 重试机制
    // ============================================================

    /**
     * 带重试的 AI 请求
     * @param {function} aiCall — 实际 AI 调用函数
     * @param {object} context — 校验上下文
     * @param {number} maxRetries — 最大重试次数
     * @returns {object} pipeline result
     */
    async function retryableAICall(aiCall, context, maxRetries){
        maxRetries = maxRetries || 2;
        var lastResult = null;

        for(var attempt = 0; attempt <= maxRetries; attempt++){
            try {
                var rawText = await aiCall();
                var result = safeEffectPipeline(rawText, context);

                if(result.success && !result.degraded){
                    return result; // 完美通过
                }

                if(result.success && result.degraded && result.narrative.length >= 50){
                    // 降级但可用
                    console.warn('[AIProtocol] degraded response on attempt ' + (attempt + 1), result.errors);
                    return result;
                }

                // 不可用，重试
                lastResult = result;
                console.warn('[AIProtocol] retry ' + (attempt + 1) + '/' + maxRetries, result.errors);

            } catch(e){
                console.error('[AIProtocol] AI call failed on attempt ' + (attempt + 1), e);
                lastResult = {
                    success: false,
                    narrative: _fallbackNarrative(context),
                    degraded: true,
                    errors: ['AI_CALL_EXCEPTION:' + e.message]
                };
            }

            if(attempt < maxRetries){
                // 指数退避
                await new Promise(function(r){ setTimeout(r, 500 * Math.pow(2, attempt)); });
            }
        }

        // 所有重试失败 → fallback
        return {
            success: false,
            narrative: _fallbackNarrative(context),
            degraded: true,
            errors: (lastResult && lastResult.errors) || ['ALL_RETRIES_EXHAUSTED']
        };
    }

    // ============================================================
    // 10. AI 与 gameState 的边界契约
    // ============================================================
    //
    // ┌──────────┐     JSON      ┌──────────────┐    effects[]    ┌───────────┐
    // │   AI     │ ────────────→ │ AIProtocol   │ ──────────────→ │  gameState│
    // │ (外部)   │  结构化响应   │ validate +   │   applyEffects  │ (内部)    │
    // │          │               │ sanitize     │                 │           │
    // └──────────┘               └──────────────┘                 └───────────┘
    //
    // 契约:
    // 1. AI 只能输出 JSON，不能输出任意文本
    // 2. AI 只能请求 EFFECT_WHITELIST 中定义的 effect
    // 3. 所有 delta 被 clamp 到安全范围
    // 4. NPC target 必须经过名称→ID 解析
    // 5. 校验失败 → fallback 叙事，不崩溃
    // 6. AI 永远不直接访问 gameState

    // ============================================================
    // 导出
    // ============================================================
    return {
        // Schema
        EFFECT_WHITELIST: EFFECT_WHITELIST,
        RESPONSE_SCHEMA: RESPONSE_SCHEMA,
        PROTOCOL_OUTPUT_FORMAT: PROTOCOL_OUTPUT_FORMAT,

        // 校验
        validateSceneResponse: validateSceneResponse,

        // 应用
        applyEffects: applyEffects,

        // 管线
        safeEffectPipeline: safeEffectPipeline,
        retryableAICall: retryableAICall,

        // Fallback
        getFallbackNarrative: _fallbackNarrative,

        // 工具
        extractJsonBlock: _extractJsonBlock
    };
})();
