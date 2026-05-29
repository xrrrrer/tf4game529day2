// === js/save-manager.js — 存档系统 ===
// 从 core.js 提取，5槽位 + 自动存档 + 版本迁移

var SAVE_KEY_PREFIX = 'tf4_simulator_save_';

/** 安全的 gameState 替换（不破坏 getter/setter 桥接） */
function safeReplaceGameState(newState) {
    if (typeof GSM !== 'undefined') GSM.mute();
    var flat = promoteSaveToNested(newState);
    if (!flat || !flat.player) { console.error('[save] 存档数据损坏'); return false; }
    gameState.player = flat.player;
    gameState.world = flat.world;
    gameState.social = flat.social;
    gameState.ai = flat.ai;
    gameState.ui = flat.ui;
    gameState.eventLog = flat.eventLog || [];
    gameState.memorySummaries = flat.memorySummaries || [];
    if (flat.world && flat.world.date) gameState.date = new Date(flat.world.date);
    if (typeof rebridgeGameState === 'function') rebridgeGameState();
    if (typeof GSM !== 'undefined') { GSM.unmute(); GSM._emit('state:reset', {}); }
    return true;
}

/**
 * 安全序列化 gameState（自动裁剪 + Date 处理）
 */
function safeStringifyGameState(gs) {
    var plain = typeof gs.toJSON === 'function' ? gs.toJSON() : gs;
    var copy = JSON.parse(JSON.stringify(plain, function(key, value) {
        if (this[key] instanceof Date) return { __date__: this[key].toISOString() };
        return value;
    }));
    copy = trimGameStateForSave(copy);
    return JSON.stringify(copy);
}

/** 通用安全序列化（不裁剪，仅 Date 处理） */
function safeStringify(obj) {
    return JSON.stringify(obj, function(key, value) {
        if (this[key] instanceof Date) return { __date__: this[key].toISOString() };
        return value;
    });
}

/**
 * 存档前自动裁剪大数据字段，防止 localStorage 超限（5MB 限制）
 * - chatHistory: 每个 NPC 只保留最近 20 条
 * - eventLog: 只保留最近 50 条
 * - memorySummaries: 只保留最近 30 条
 * - gossipLog: 只保留最近 40 条
 */
function trimGameStateForSave(state) {
    // chatHistory
    if (state.chatHistory && typeof state.chatHistory === 'object') {
        var trimmed = {};
        Object.keys(state.chatHistory).forEach(function(npcId) {
            var hist = state.chatHistory[npcId];
            if (Array.isArray(hist) && hist.length > 20) {
                trimmed[npcId] = hist.slice(-20);
            } else if (Array.isArray(hist)) {
                trimmed[npcId] = hist;
            }
        });
        state.chatHistory = trimmed;
    }
    // eventLog
    if (Array.isArray(state.eventLog) && state.eventLog.length > 50) {
        state.eventLog = state.eventLog.slice(-50);
    }
    // memorySummaries
    if (Array.isArray(state.memorySummaries) && state.memorySummaries.length > 30) {
        state.memorySummaries = state.memorySummaries.slice(-30);
    }
    // gossipLog
    if (Array.isArray(state.gossipLog) && state.gossipLog.length > 40) {
        state.gossipLog = state.gossipLog.slice(-40);
    }
    return state;
}
function safeParse(str) {
    return JSON.parse(str, function(key, value) {
        if (value && typeof value === 'object' && value.__date__) return new Date(value.__date__);
        return value;
    });
}

function promoteSaveToNested(flat){
    if(flat.player) return flat; // already nested

    const g = {
        player: {},
        world: {},
        social: {},
        ai: {},
        ui: {},
        eventLog: flat.eventLog || [],
        memorySummaries: flat.memorySummaries || []
    };

    const pm = ['identityType','masterName','playerAttributes','playerFocus','trackConfig','masterNpcId','primaryTarget','selectedClassmate','learnedSkills','fansiteTargetType','chatHistory','staffRelations','fansiteRelations','observerRelations','temporaryDislike'];
    const wm = ['date','globalRisk','globalHeat','currentPhaseIndex','phaseJustChanged','triggeredEvents','roundCount','infiltrationCooldown','gameEnded','worldState','companyState','groupAtmosphere','pendingEvents','roomPairs'];
    const sm = ['npcs','gossipLog','customCPs','socialState'];
    const am = ['isAiMode','aiConfigured','aiRetryCount','aiDirector'];
    const um = ['currentScene','selectedOptions','roundChanges','_cpResult','_roundModalShown'];

    for(const k of pm) if(k in flat) g.player[k] = flat[k];
    for(const k of wm) if(k in flat){
        g.world[k] = flat[k];
        if(k === 'date') g.world[k] = new Date(flat[k]);
    }
    for(const k of sm) if(k in flat) g.social[k] = flat[k];
    for(const k of am) if(k in flat) g.ai[k] = flat[k];
    for(const k of um) if(k in flat) g.ui[k] = flat[k];

    return g;
}

function getAllSaves(){
    var saves = [];
    for(var i = 1; i <= 5; i++){
        var raw = localStorage.getItem(SAVE_KEY_PREFIX + i);
        if(raw){
            try {
                var data = safeParse(raw);
                saves.push({
                    slot: i,
                    timestamp: data.timestamp,
                    saveDate: data.saveDate,
                    identityType: data.gameState?.identityType,
                    masterName: data.gameState?.masterName,
                    roundCount: data.gameState?.roundCount,
                    version: data.version
                });
            } catch(e){ /* corrupted save, skip */ }
        }
    }
    return saves.sort(function(a,b){ return b.timestamp - a.timestamp; });
}

function saveGame(){
    if(!gameState.identityType){ showToast('\u8bf7\u5148\u5f00\u59cb\u6e38\u620f~', 2000); return; }
    const saves = getAllSaves();
    let h = '<div style="font-weight:700;color:var(--pink-dark);">\ud83d\udcbe\u9009\u62e9\u5b58\u6863\u69fd\u4f4d</div>';
    for(let i = 1; i <= 5; i++){
        const es = saves.find(function(s){ return s.slot === i; });
        if(es){
            h += '<div class="memory-item" data-action="confirmSave" data-slot="' + i + '" data-overwrite="true" style="background:var(--lavender-light);"><strong>\u69fd\u4f4d' + i + '</strong>(\u5df2\u6709)<br><small>' + escapeHtml(es.identityType) + '\u00b7' + escapeHtml(es.masterName) + '\u00b7\u7b2c' + es.roundCount + '\u8f6e</small></div>';
        } else {
            h += '<div class="memory-item" data-action="confirmSave" data-slot="' + i + '" data-overwrite="false"><strong>\u69fd\u4f4d' + i + '</strong>(\u7a7a)</div>';
        }
    }
    h += '<button class="btn-sm" style="background:#f0f0f0;margin-top:4px;" data-action="closeModal">\u53d6\u6d88</button>';
    openModal('\ud83d\udcbe\u4fdd\u5b58\u6e38\u620f', h);
}

function confirmSave(slot, overwrite){
    if(overwrite && !confirm('\u8986\u76d6\u69fd\u4f4d' + slot + '\uff1f')) return;
    try {
        const saveData = {
            version: '26.0',
            slot: slot,
            timestamp: Date.now(),
            saveDate: new Date().toLocaleString('zh-CN'),
            gameState: safeParse(safeStringifyGameState(gameState))
        };
        localStorage.setItem(SAVE_KEY_PREFIX + slot, safeStringify(saveData));
        closeModal(document.querySelector('.modal-overlay'));
        showToast('\ud83d\udcbe\u5df2\u4fdd\u5b58\u5230\u69fd\u4f4d' + slot + '\uff01', 2500);
    } catch(e){
        showToast('\u5b58\u6863\u5931\u8d25: ' + e.message, 2000);
        console.error('[save] confirmSave error:', e);
    }
}

function migrateSaveData(data){
    if(Array.isArray(data.npcs)){
        data.npcs = data.npcs.map(function(n){
            // [修复2] 单向迁移：旧字段 → stats，仅此一次
            var migrated = createNpcState(n);
            var oldRel = n.relationship || {};
            // 从旧结构提取残留值到 stats
            if(!migrated.stats.trust && oldRel.trust) migrated.stats.trust = oldRel.trust;
            if(!migrated.stats.stress && n.mental && typeof n.mental.stress==='number') migrated.stats.stress = n.mental.stress;
            if(!migrated.stats.confidence && n.mental && typeof n.mental.confidence==='number') migrated.stats.confidence = n.mental.confidence;
            if(!migrated.stats.dependence && oldRel.dependence) migrated.stats.dependence = oldRel.dependence;
            // 旧字段不再保留在 npc 对象上（createNpcState 已设 getter）
            migrated.career = Object.assign({}, migrated.career, (n.career || {}));
            migrated.memories = n.memories || migrated.memories;
            migrated.careerSummary = n.careerSummary || migrated.careerSummary;
            migrated.mood = n.mood || migrated.mood;
            return migrated;
        });
    }

    const defaults = {
        gossipLog: [],
        roundChanges: [],
        roomPairs: [],
        masterNpcId: null,
        primaryTarget: null,
        temporaryDislike: {},
        staffRelations: {},
        fansiteRelations: {},
        observerRelations: {},
        selectedOptions: [],
        customCPs: [],
        pendingEvents: [],
        _cpResult: null,
        _roundModalShown: false,
        aiRetryCount: 0,
        fansiteTargetType: 'general',
        learnedSkills: [],
        infiltrationCooldown: 0,
        globalRisk: data.globalRisk ?? 12,
        globalHeat: data.globalHeat ?? 18,
        worldState: data.worldState || Object.assign({}, DEFAULT_WORLD_STATE),
        companyState: data.companyState || Object.assign({}, DEFAULT_COMPANY_STATE),
        socialState: data.socialState || Object.assign({}, DEFAULT_SOCIAL_STATE),
        groupAtmosphere: data.groupAtmosphere || Object.assign({}, DEFAULT_GROUP_ATMOSPHERE),
        aiDirector: data.aiDirector || Object.assign({}, DEFAULT_AI_DIRECTOR),
        memorySummaries: data.memorySummaries || [],
        playerFocus: data.playerFocus || {career: 50, romance: 30, friendship: 40, survival: 60}
    };

    if(data.worldState && data.worldState.companyPressure !== undefined){
        data.worldState.survivalPressure = data.worldState.companyPressure;
    }
    if(data.companyState && data.companyState.controversyTolerance !== undefined){
        data.companyState.controversyLevel = data.companyState.controversyTolerance;
    }

    for(const key in defaults){
        if(!(key in data)) data[key] = defaults[key];
    }
    return data;
}

function loadGame(){
    const saves = getAllSaves();
    if(saves.length === 0){ showToast('\u8fd8\u6ca1\u6709\u5b58\u6863~', 2000); return; }
    let h = '<div style="font-weight:700;color:var(--pink-dark);">\ud83d\udcc2\u9009\u62e9\u5b58\u6863\u8bfb\u53d6</div>';
    saves.forEach(function(s){
        h += '<div class="memory-item" data-action="confirmLoad" data-slot="' + s.slot + '" style="background:var(--mint-light);"><strong>\u69fd\u4f4d' + s.slot + '</strong><br><small>' + escapeHtml(s.identityType) + '\u00b7' + escapeHtml(s.masterName) + '\u00b7\u7b2c' + s.roundCount + '\u8f6e</small><button class="btn-sm btn-coral" style="float:right;" data-action="confirmDelete" data-slot="' + s.slot + '">\ud83d\uddd1\ufe0f</button></div>';
    });
    h += '<button class="btn-sm" style="background:#f0f0f0;margin-top:4px;" data-action="closeModal">\u53d6\u6d88</button>';
    openModal('\ud83d\udcc2\u8bfb\u53d6\u5b58\u6863', h);
}

function confirmLoad(slot){
    const raw = localStorage.getItem(SAVE_KEY_PREFIX + slot);
    if(!raw){ showToast('\u5b58\u6863\u4e0d\u5b58\u5728', 2000); return; }
    try {
        var saveData = safeParse(raw);
        var currentVersion = '26.0';
        var needsMigration = !saveData.version || saveData.version !== currentVersion;

        if(needsMigration){
            var oldVersion = saveData.version || '\u672a\u77e5';
            var migrated = migrateSaveData(saveData.gameState);
            safeReplaceGameState(migrated);
            try {
                saveData.version = currentVersion;
                saveData.gameState = safeParse(safeStringifyGameState(gameState));
                saveData.timestamp = Date.now();
                localStorage.setItem(SAVE_KEY_PREFIX + slot, safeStringify(saveData));
            } catch(saveError){
                console.warn('\u81ea\u52a8\u4fdd\u5b58\u8fc1\u79fb\u540e\u5b58\u6863\u5931\u8d25:', saveError);
            }
            console.log('\u2705 \u5b58\u6863\u5df2\u4ece v' + oldVersion + ' \u8fc1\u79fb\u5230 v' + currentVersion);
            showToast('\ud83d\udcc2 \u65e7\u7248\u5b58\u6863\u5df2\u81ea\u52a8\u66f4\u65b0 (v' + oldVersion + ' \u2192 v' + currentVersion + ')', 3000);
        } else {
            safeReplaceGameState(saveData.gameState);
        }

        gameState.trackConfig = TRACK_CONFIGS[gameState.identityType] || TRACK_CONFIGS['\u968f\u884c\u52a9\u7406'];
        gameState.currentPhaseIndex = getCurrentPhase();
        if(gameState.identityType === '\u524d\u7ebf\u7ad9\u59d0'){
            gameState._fansiteNPCs = null;
        }

        document.getElementById('start-screen').classList.add('hidden');
        document.getElementById('game-screen').classList.remove('hidden');
        if(gameState.isAiMode && gameState.aiConfigured){
            document.getElementById('ai-mode-toggle').checked = true;
            document.getElementById('ai-full-config').classList.add('show');
        }

        updateAllAges();
        updateUI();
        updateQuickStats();
        updateTopBarButtons();
        startAutoSave();
        closeModal(document.querySelector('.modal-overlay'));

        if(gameState.roundCount > 0){
            const phase = TIMELINE_PHASES[gameState.currentPhaseIndex];
            generateRound(phase.emoji + ' ' + phase.name, '\u4ece\u5b58\u6863\u7ee7\u7eed\u6e38\u620f...');
        }
        showToast('\ud83d\udcc2 \u8bfb\u6863\u6210\u529f\uff01', 2500);
    } catch(e){
        console.error('\u8bfb\u6863\u5931\u8d25:', e);
        showToast('\u8bfb\u6863\u5931\u8d25\uff0c\u5b58\u6863\u53ef\u80fd\u5df2\u635f\u574f', 2000);
    }
}

function confirmDelete(slot){
    if(confirm('\u5220\u9664\u69fd\u4f4d' + slot + '\u5b58\u6863\uff1f')){
        localStorage.removeItem(SAVE_KEY_PREFIX + slot);
        closeModal(document.querySelector('.modal-overlay'));
        showToast('\ud83d\uddd1\ufe0f\u5df2\u5220\u9664', 2000);
        setTimeout(function(){ loadGame(); }, 300);
    }
}

function resetGame(){
    if(!confirm('\u786e\u5b9a\u8981\u91cd\u7f6e\u6e38\u620f\u5417\uff1f\u6240\u6709\u672a\u4fdd\u5b58\u7684\u8fdb\u5ea6\u5c06\u4e22\u5931\uff01')) return;
    var aim = gameState.isAiMode;
    var configured = gameState.aiConfigured;

    // 使用安全替换：GSM muted → 逐层替换 → rebridge → GSM unmuted → emit
    safeReplaceGameState({
        player: {
            identityType: '', masterName: '', playerAttributes: {},
            playerFocus: {career: 50, romance: 30, friendship: 40, survival: 60},
            trackConfig: null, masterNpcId: null, primaryTarget: null,
            selectedClassmate: null, learnedSkills: [], fansiteTargetType: 'general',
            chatHistory: {}, staffRelations: {}, fansiteRelations: {},
            observerRelations: {}, temporaryDislike: {}
        },
        world: {
            date: new Date(2026, 4, 24), globalRisk: 12, globalHeat: 18,
            currentPhaseIndex: 0, phaseJustChanged: false, triggeredEvents: [],
            roundCount: 1, infiltrationCooldown: 0, gameEnded: false,
            worldState: Object.assign({}, DEFAULT_WORLD_STATE),
            companyState: Object.assign({}, DEFAULT_COMPANY_STATE),
            groupAtmosphere: Object.assign({}, DEFAULT_GROUP_ATMOSPHERE),
            pendingEvents: [], roomPairs: []
        },
        social: {
            npcs: [], gossipLog: [], customCPs: [],
            socialState: Object.assign({}, DEFAULT_SOCIAL_STATE)
        },
        ai: {
            isAiMode: aim, aiConfigured: configured, aiRetryCount: 0,
            aiDirector: Object.assign({}, DEFAULT_AI_DIRECTOR)
        },
        ui: {
            currentScene: '\u5e8f\u7ae0', selectedOptions: [],
            roundChanges: [], _cpResult: null, _roundModalShown: false
        },
        eventLog: [],
        memorySummaries: []
    });

    closeAllModals();
    document.getElementById('game-screen').classList.add('hidden');
    document.getElementById('start-screen').classList.remove('hidden');
    document.getElementById('story-content').innerHTML = '';
    document.getElementById('options-display').innerHTML = '';
    document.getElementById('custom-action-zone').classList.add('hidden');
    document.getElementById('data-panel').classList.add('hidden');
    updateTopBarButtons();
    updateQuickStats();
    startAutoSave();
    showToast('\ud83d\udd04 \u6e38\u620f\u5df2\u5b8c\u5168\u91cd\u7f6e', 2000);
}

function autoSaveGame(){
    if(gameState.identityType && gameState.roundCount > 0){
        try {
            const saveData = {
                version: '26.0',
                slot: 0,
                timestamp: Date.now(),
                saveDate: new Date().toLocaleString('zh-CN'),
                gameState: safeParse(safeStringifyGameState(gameState))
            };
            localStorage.setItem(SAVE_KEY_PREFIX + 'auto', safeStringify(saveData));
        } catch(e){ /* silent fail */ }
    }
}
