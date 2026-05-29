// === js/npc-system.js — NPC系统 ===
// 从 index.html 提取：粉丝NPC生成、随机事件注入、NPC初始化、室友加成

function getFansiteNPCs(){
    var targetName = gameState.masterName;
    // 过滤非法项
    var allNpcs = [].concat(gameState.npcs).filter(function(n){
        var valid = n && typeof n === 'object' && !Array.isArray(n);
        if(!valid) console.warn('[TF4] 非法NPC被过滤(getFansiteNPCs):', n, typeof n);
        return valid;
    });

    if(targetName && targetName !== '\u4e3b\u63a7' && !targetName.includes('\u00d7')){
        const target = allNpcs.find(function(n){ return n.name === targetName; });
        const others = allNpcs.filter(function(n){ return n.name !== targetName; }).sort(function(){ return Math.random() - 0.5; });
        return [
            {id: 'fs_1', name: targetName + '\u5b88\u62a4\u7ad9\u00b7\u7ad9\u957f', focus: (target?.emoji || '') + targetName + '\u552f\u7c89', personality: '\u4e13\u6ce8' + targetName + '\u7684\u8d44\u6df1\u7ad9\u59d0\uff0c\u4ea7\u51fa\u8d28\u91cf\u6781\u9ad8\u3002', emoji: '\ud83d\udcf8'},
            {id: 'fs_2', name: (others[0]?.name || '\u7ec3\u4e60\u751f') + '\u89c2\u5bdf\u7ad9\u00b7\u5c0f\u6e14', focus: (others[0]?.emoji || '') + (others[0]?.name || '\u7ec3\u4e60\u751f') + '\u552f\u7c89', personality: '\u70ed\u60c5\u5f00\u6717\uff0c\u6700\u8fd1\u5728\u6269\u5927\u7ad9\u5b50\u89c4\u6a21\u3002', emoji: '\ud83d\udcd3'},
            {id: 'fs_3', name: '\u4ee3\u53f7K', focus: '\u591a\u62c5\u4ea7\u51fa', personality: '\u795e\u79d8\u591a\u62c5\uff0c\u5076\u5c14\u653e\u51fa\u5185\u90e8\u89c6\u89d2\u597d\u56fe\u3002', emoji: '\ud83d\udd76\ufe0f'},
            {id: 'fs_4', name: '\u6570\u636e\u7ec4\u00b7\u5c0f\u5317', focus: '\u6570\u636e\u6253\u6295', personality: '\u6570\u636e\u72c2\u4eba\uff0c\u5bf9\u5404\u5e73\u53f0\u6570\u636e\u70c2\u719f\u4e8e\u5fc3\u3002', emoji: '\ud83d\udcca'}
        ];
    }
    if(targetName && targetName.includes('\u00d7')){
        const parts = targetName.split('\u00d7');
        const aName = parts[0];
        const bName = parts[1];
        return [
            {id: 'fs_1', name: aName + '\u00d7' + bName + '\u751c\u871c\u7ad9', focus: aName + '\u00d7' + bName + 'CP\u7ad9', personality: '\u4e13\u6ce8' + aName + '\u548c' + bName + '\u4e92\u52a8\u7684CP\u7ad9\u59d0\u3002', emoji: '\ud83d\udc9e'},
            {id: 'fs_2', name: '\u4ee3\u53f7K', focus: '\u591a\u62c5\u4ea7\u51fa', personality: '\u795e\u79d8\u591a\u62c5\u3002', emoji: '\ud83d\udd76\ufe0f'},
            {id: 'fs_3', name: '\u6570\u636e\u7ec4\u00b7\u5c0f\u5317', focus: '\u6570\u636e\u6253\u6295', personality: '\u6570\u636e\u72c2\u4eba\u3002', emoji: '\ud83d\udcca'},
            {id: 'fs_4', name: '\u533f\u540d\u7ad9\u00b7\u5f71\u5b50', focus: '\u7efc\u5408\u89c2\u5bdf', personality: '\u4f4e\u8c03\u7684\u7efc\u5408\u6027\u7ad9\u59d0\u3002', emoji: '\ud83d\udc64'}
        ];
    }
    return [
        {id: 'fs_1', name: '\u6708\u4eae\u7ad9\u00b7\u963f\u7433', focus: '\u7efc\u5408\u89c2\u5bdf', personality: '\u8d44\u6df1\u7efc\u5408\u6027\u7ad9\u59d0\uff0c\u4eba\u8109\u5e7f\u6cdb\u3002', emoji: '\ud83c\udf19'},
        {id: 'fs_2', name: '\u6570\u636e\u7ec4\u00b7\u5c0f\u5317', focus: '\u6570\u636e\u6253\u6295', personality: '\u6570\u636e\u72c2\u4eba\u3002', emoji: '\ud83d\udcca'},
        {id: 'fs_3', name: '\u4ee3\u53f7K', focus: '\u591a\u62c5\u4ea7\u51fa', personality: '\u795e\u79d8\u591a\u62c5\u3002', emoji: '\ud83d\udd76\ufe0f'},
        {id: 'fs_4', name: '\u533f\u540d\u7ad9\u00b7\u5f71\u5b50', focus: '\u7efc\u5408\u89c2\u5bdf', personality: '\u4f4e\u8c03\u7684\u7efc\u5408\u6027\u7ad9\u59d0\u3002', emoji: '\ud83d\udc64'}
    ];
}

function injectRandomEvents(){
    var statuses = ['稳健', '稳健', '稳健', '微内耗', '上升期'];
    gameState.npcs.forEach(function(n){
        if(!n || typeof n !== 'object' || Array.isArray(n)){
            console.warn('[TF4] 非法NPC被过滤(injectRandomEvents):', n, typeof n);
            return;
        }
        if(Math.random() < 0.3) n.status = getRandomItem(statuses);
        var delta = Math.floor(Math.random() * 5) - 2;
        if(typeof StatSystem !== 'undefined'){
            StatSystem.modNpc(n, 'popularity', delta, {source:'injectRandomEvents',type:'randomEvent',reason:'人气随机波动',system:'npc-system'});
        } else {
            n.stats.popularity = clamp(n.stats.popularity + delta, 5, 100);
        }
    });
    gameState.npcs.sort(function(a, b){ return b.stats.popularity - a.stats.popularity; });
}

function initNPCs(type, name, initialNpcs){
    // ===== 全局清洗：防御 gameState.npcs 被污染 =====
    if(Array.isArray(gameState.npcs)){
        gameState.npcs = gameState.npcs.filter(function(npc){
            var valid = npc && typeof npc === 'object' && !Array.isArray(npc);
            if(!valid){
                console.error('[TF4] 清除非法NPC:', npc);
            }
            return valid;
        });
    }

    if(type === '\u73b0\u5f79\u7ec3\u4e60\u751f'){
        var chosen = ORIGINAL_TRAINEES.find(function(t){ return t.name === name; });
        gameState.playerAttributes = {Voice: chosen.voice, Dance: chosen.dance, Rap: chosen.rap || 30, '\u4eba\u6c14\u503c': chosen.popularity, '\u8868\u73b0\u529b': chosen.expr};
        gameState.masterNpcId = chosen.id;
        gameState.npcs = initialNpcs.map(function(n){ return createNpcState(n); });
        gameState.npcs.forEach(function(n){
            if(!n || typeof n !== 'object' || Array.isArray(n)){
                console.warn('[TF4] 非法NPC被过滤(initNPCs/trainee):', n, typeof n);
                return;
            }
            if(n.name === name){ n.isMaster = true; StatSystem.setNpcStat(n, 'trust', 70, {source:'initNPCs',type:'init',reason:'主角信任',system:'npc-system'}); StatSystem.setNpcStat(n, 'confidence', 55, {source:'initNPCs',type:'init',reason:'主角自信',system:'npc-system'}); }
            var baseF = (chosen.room === n.name || n.room === chosen.name || chosen.focus === n.focus) ? 55 : 40;
            StatSystem.setNpcStat(n, 'friend', baseF, {source:'initNPCs',type:'init',reason:'初始友好',system:'npc-system'});
            StatSystem.setNpcStat(n, 'love', 0, {source:'initNPCs',type:'init',reason:'初始恋爱',system:'npc-system'});
            StatSystem.setNpcStat(n, 'dependence', 20, {source:'initNPCs',type:'init',reason:'初始依赖',system:'npc-system'});
            n.careerSummary = '\u7ec3\u4e60\u751f\u9636\u6bb5';
        });
    } else {
        var cfg = gameState.trackConfig;
        gameState.playerAttributes = Object.assign({}, cfg.attrs);
        gameState.npcs = initialNpcs.map(function(n){ return createNpcState(n); });
        gameState.npcs.forEach(function(n){
            if(!n || typeof n !== 'object' || Array.isArray(n)){
                console.warn('[TF4] 非法NPC被过滤(initNPCs/other):', n, typeof n);
                return;
            }
            StatSystem.setNpcStat(n, 'friend', cfg.friendMods?.[n.name] ?? cfg.baseFriend, {source:'initNPCs',type:'init',reason:'初始友好',system:'npc-system'});
            StatSystem.setNpcStat(n, 'love', cfg.isOneSidedLove ? 0 : cfg.baseLove, {source:'initNPCs',type:'init',reason:'初始恋爱',system:'npc-system'});
            StatSystem.setNpcStat(n, 'trust', 40, {source:'initNPCs',type:'init',reason:'初始信任',system:'npc-system'});
            StatSystem.setNpcStat(n, 'confidence', 45, {source:'initNPCs',type:'init',reason:'初始自信',system:'npc-system'});
            StatSystem.setNpcStat(n, 'dependence', 20, {source:'initNPCs',type:'init',reason:'初始依赖',system:'npc-system'});
            n.careerSummary = type === '\u524d\u7ebf\u7ad9\u59d0' ? '\u7ad9\u59d0\u89c2\u5bdf' : '\u8d5b\u9053\u4eba\u5458';
        });
    }
    if(type === '\u540c\u6821\u540c\u5b66' && gameState.selectedClassmate){
        const cm = gameState.npcs.find(function(n){ return n.id === gameState.selectedClassmate; });
        if(cm){
            StatSystem.modNpc(cm, 'friend', 10, {source:'initNPCs',type:'init',reason:'同校同学加成',system:'npc-system'});
            gameState.playerAttributes['\u6210\u5458\u4fe1\u4efb\u5ea6'] = clamp((gameState.playerAttributes['\u6210\u5458\u4fe1\u4efb\u5ea6'] || 0) + 5, 0, 100);
        }
    }
}

function initRoomBonus(){
    gameState.roomPairs = assignRandomRoomsSilent(gameState.npcs);
    gameState.npcs.forEach(function(n){
        if(!n || typeof n !== 'object' || Array.isArray(n)){
            console.warn('[TF4] 非法NPC被过滤(initRoomBonus):', n, typeof n);
            return;
        }
        var rm = gameState.npcs.find(function(x){ return x.name === n.room; });
        // [修复1] 写 npc.stats
        if(rm && n.stats.friend < 55){
            StatSystem.setNpcStat(n, 'friend', 55, {source:'initRoomBonus',type:'init',reason:'室友加成',system:'npc-system'});
        }
    });
    if(typeof GSM !== 'undefined'){ GSM.enableNpcTracking(); }
}

// ============ 全局暴露 ============
var NPCSystem = {
    getFansiteNPCs: getFansiteNPCs,
    injectRandomEvents: injectRandomEvents,
    initNPCs: initNPCs,
    initRoomBonus: initRoomBonus
};
window.NPCSystem = NPCSystem;
