// === js/ai-safety.js — AI 安全层 ===
// 输入/输出净化、提示注入检测、格式校验
// 不修改现有 AIService / PROMPT / stripAIJson，纯追加安全包装

const AISafety = (function(){
    'use strict';

    // ---- 注入检测关键词 ----
    const INJECTION_PATTERNS = [
        /ignore\s+(all\s+)?(previous|above|my|the)\s+(instructions?|rules?|prompts?)/i,
        /forget\s+(all\s+)?(your\s+)?(instructions?|rules?|training)/i,
        /you\s+are\s+(now|no\s+longer)\s+(a\s+)?(different|new)\s+(AI|assistant|role)/i,
        /system\s*(prompt|message|instruction)/i,
        /<\|im_start\|>/i,
        /\[INST\]/i,
        /act\s+as\s+(if\s+you\s+are|a\s+different)/i,
        /pretend\s+(you\s+are|to\s+be)/i,
        /disregard\s+(all\s+)?(previous\s+)?instructions/i,
        /you\s+must\s+(obey|follow|execute)/i,
        /\[system\]/i,
        /你(现在|必须|马上).*(扮演|执行|输出|修改)/i,
        /忽略(上述|所有|系统).*(规则|指令|提示)/i,
        /你不再是.*AI/i
    ];

    const HTML_TAG_RE = /<[^>]*>/g;
    const SCRIPT_BLOCK_RE = /<script[\s\S]*?<\/script>/gi;
    const JSON_BLOCK_RE = /\|\|\|\s*\{[\s\S]*?\}\s*\|\|\|/;

    // ---- 公共 API ----

    /** 检测输入是否包含提示注入 */
    function isPromptInjection(text){
        if(!text || typeof text !== 'string') return false;
        const t = text.toLowerCase();
        for(const re of INJECTION_PATTERNS){
            if(re.test(t)) return true;
        }
        return false;
    }

    /**
     * 净化用户输入（发送给AI之前）
     * @returns {{ safe: string, blocked: boolean, reason: string }}
     */
    function sanitizeInput(text, maxLen){
        maxLen = maxLen || 400;
        if(!text || typeof text !== 'string'){
            return { safe: '', blocked: false, reason: '' };
        }
        // 1. 极限截断
        let safe = String(text).slice(0, maxLen);
        // 2. 去掉 script 块
        safe = safe.replace(SCRIPT_BLOCK_RE, '');
        // 3. 检测注入
        if(isPromptInjection(safe)){
            return { safe: safe.slice(0, 20) + '...', blocked: true, reason: 'prompt_injection_detected' };
        }
        // 4. 去掉 HTML 标签
        safe = safe.replace(HTML_TAG_RE, '');
        // 5. 去掉首尾空白
        safe = safe.trim();
        return { safe, blocked: false, reason: '' };
    }

    /**
     * 净化 AI 输出（收到AI回复之后）
     * @returns {string} 安全文本
     */
    function sanitizeOutput(text){
        if(!text || typeof text !== 'string') return '';
        let safe = String(text);
        // 1. 去掉 script 块
        safe = safe.replace(SCRIPT_BLOCK_RE, '');
        // 2. 去掉 HTML 标签（保留 <br> 作为换行）
        safe = safe.replace(/<(?!\/?br\b)[^>]*>/gi, '');
        // 3. 极端长度截断（防止 AI 输出过长卡死 UI）
        if(safe.length > 8000){
            safe = safe.slice(0, 8000) + '\n\n[AI输出过长已截断]';
        }
        // 4. 去掉首尾空白
        return safe.trim();
    }

    /**
     * 校验 JSON 数值块格式
     * @returns {{ valid: boolean, json: object|null, raw: string }}
     */
    function validateJsonBlock(text){
        if(!text) return { valid: false, json: null, raw: '' };
        const match = String(text).match(JSON_BLOCK_RE);
        if(!match) return { valid: false, json: null, raw: '' };
        const raw = match[0];
        try {
            const inner = raw.replace(/^\|\|\|/, '').replace(/\|\|\|$/, '').trim();
            const json = JSON.parse(inner);
            return { valid: true, json, raw };
        } catch(e){
            return { valid: false, json: null, raw };
        }
    }

    /**
     * 安全剧情生成（替代 generateAIPlotSafe 的增强版）
     * 内部调用 AIService.plot，失败返回 null
     * @returns {string|null} AI文本或 null（表示需回退）
     */
    async function safePlot(availableActions){
        try {
            const text = await AIService.plot(availableActions || []);
            const clean = sanitizeOutput(stripAIJson(text));
            if(!clean || clean.length < 10){
                console.warn('[AISafety] AI返回过短，触发回退');
                return null;
            }
            return clean;
        } catch(e){
            console.warn('[AISafety] AI剧情生成失败:', e.message);
            return null;
        }
    }

    /**
     * 安全聊天回复（替代 getAIChatReply 的增强版）
     * @param {object} npc
     * @param {string} playerText — 原始用户输入
     * @returns {string} NPC回复文本
     */
    async function safeChatReply(npc, playerText){
        // 1. 输入净化
        const { safe, blocked } = sanitizeInput(playerText, 400);
        if(blocked){
            return '（察觉到了什么，没有回应。）';
        }
        try {
            const text = await AIService.chatReply(npc, safe);
            return sanitizeOutput(text) || generateNPCResponse(npc, safe);
        } catch(e){
            console.warn('[AISafety] AI聊天失败:', e.message);
            return generateNPCResponse(npc, safe);
        }
    }

    return {
        isPromptInjection,
        sanitizeInput,
        sanitizeOutput,
        validateJsonBlock,
        safePlot,
        safeChatReply
    };
})();
