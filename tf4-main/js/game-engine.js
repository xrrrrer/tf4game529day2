// === js/game-engine.js — 游戏引擎（回合系统 + 数值结算） ===
// 从 index.html 提取核心游戏循环
// 依赖：constants.js, core.js, modal-manager.js, ui-render.js, ai-director.js, npc-system.js

// === 并发控制 ===
var _roundToken = 0;

function _nextRoundToken() { return ++_roundToken; }

function executeSelectedOptions(){
    try{
        if(!Array.isArray(gameState.selectedOptions)||gameState.selectedOptions.length===0){
            showToast('\u8bf7\u81f3\u5c11\u9009\u62e9\u4e00\u4e2a\u884c\u52a8~',2000);
            return;
        }
        for(const opt of [...gameState.selectedOptions]){
            try{
                if(!opt)continue;
                if(opt.isInfiltration){
                    handleInfiltration(opt.npcId);
                }else{
                    const npcExists=gameState.npcs.find(function(n){return n.id===opt.npcId;});
                    if(!npcExists){
                        console.error('executeSelectedOptions: npc not found',opt);
                        continue;
                    }
                    executeSettlement(opt.npcId,opt.changes||{},opt.pChanges||{},opt.riskMod||0,opt.heatMod||0);
                }
                // Phase 3: 事件触发效果（基于 E01-E08 类型）
                if(opt._eventId && typeof StatSystem !== 'undefined' && typeof EventRegistry !== 'undefined'){
                    var evtDef = EventRegistry.get(opt._eventId);
                    if(evtDef && evtDef.eventType){
                        var targetNpc = gameState.npcs.find(function(n){return n.id===opt.npcId;});
                        if(targetNpc){
                            StatSystem._applyEventEffects(targetNpc, evtDef.eventType, {interactionWeight:1,eventImpact:1,favorViolation:0});
                        }
                    }
                }
            }catch(optErr){
                console.error('Error processing selected option:',opt,optErr);
            }
        }
    }catch(err){
        console.error('executeSelectedOptions fatal error:',err);
    }finally{
        try{gameState.selectedOptions=[];}catch(e){console.error('Clearing selectedOptions failed',e);}
        try{advanceTimeAndContinue();}catch(e){
            console.error('advanceTimeAndContinue threw:',e);
            setTimeout(function(){
                try{advanceTimeAndContinue();}catch(e2){console.error('Fallback advanceTimeAndContinue failed:',e2);}
            },100);
        }
    }
}

function generateOptionsForTrack(trackType, npcs){
    // 优先使用 EventEngine（动态权重 + 冷却 + 稀有度）
    if (typeof EventEngine !== 'undefined' && EventEngine.generateOptions) {
        try {
            var engineOptions = EventEngine.generateOptions(trackType);
            if (engineOptions && engineOptions.length >= 3) {
                return engineOptions;
            }
        } catch(e) {
            console.warn('[generateOptionsForTrack] EventEngine 异常，回退到旧逻辑:', e.message);
        }
    }
    // ===== 旧逻辑（fallback） =====
    console.warn('[DEPRECATED] generateOptionsForTrack 使用旧硬编码逻辑，建议检查 EventEngine 事件注册');
    var options=[];const phase=TIMELINE_PHASES[gameState.currentPhaseIndex];const pool=trackType==='\u73b0\u5f79\u7ec3\u4e60\u751f'?npcs.filter(function(n){return !n.isMaster;}):npcs;const shuffledAll=[...pool].sort(function(){return Math.random()-0.5;});const n1=shuffledAll[0],n2=shuffledAll[1],n3=shuffledAll[2],n4=shuffledAll[3],n5=shuffledAll[4],n6=shuffledAll[5];if(trackType==='\u968f\u884c\u52a9\u7406'){options.push({text:'\ud83d\udccb\u6838\u5bf9'+n1.emoji+n1.name+'\u548c'+n2.emoji+n2.name+'\u7684\u65e5\u7a0b',npcId:n1.id,changes:{friend:2},pChanges:{'\u804c\u4e1a\u719f\u7ec3\u5ea6':3},riskMod:-1,heatMod:0,style:'neutral',label:'\ud83d\udccb\u5de5\u4f5c'},{text:'\ud83e\udec2\u7ed9'+n5.emoji+n5.name+'\u7559\u591c\u5bb5',npcId:n5.id,changes:{friend:8},pChanges:{'\u8fdd\u89c4\u504f\u8892\u503c':3},riskMod:3,heatMod:0,style:'warm',label:'\ud83e\udec2\u5173\u6000'},{text:'\u2615\u4e0e'+n3.emoji+n3.name+'\u95f2\u804a',npcId:n3.id,changes:{friend:3},pChanges:{'\u804c\u4e1a\u719f\u7ec3\u5ea6':1},riskMod:0,heatMod:0,style:'warm',label:'\u2615\u793e\u4ea4'},{text:'\ud83e\ude79\u5e2e'+n6.emoji+n6.name+'\u5907\u836f',npcId:n6.id,changes:{friend:5},pChanges:{'\u8fdd\u89c4\u504f\u8892\u503c':2},riskMod:1,heatMod:0,style:'warm',label:'\ud83e\udec2\u5173\u6000'},{text:'\ud83d\udcdd\u8bb0\u5f55'+n4.emoji+n4.name+'\u72b6\u6001',npcId:n4.id,changes:{friend:1},pChanges:{'\u804c\u4e1a\u719f\u7ec3\u5ea6':2},riskMod:-2,heatMod:0,style:'neutral',label:'\ud83d\udccb\u5de5\u4f5c'},{text:'\ud83d\udcac\u8ba8\u8bba'+n2.emoji+n2.name,npcId:n2.id,changes:{friend:0},pChanges:{'\u804c\u573a\u664b\u5347\u503c':2},riskMod:1,heatMod:1,style:'neutral',label:'\u2615\u793e\u4ea4'});}else if(trackType==='\u7269\u6599\u5bfc\u6f14'){options.push({text:'\ud83c\udfa5\u7b56\u5212'+n1.emoji+n1.name+'\u4e3b\u9898',npcId:n1.id,changes:{friend:4},pChanges:{'\u804c\u4e1a\u719f\u7ec3\u5ea6':3},riskMod:1,heatMod:5,style:'neutral',label:'\ud83c\udfa5\u7b56\u5212'},{text:'\u2702\ufe0f\u589e\u52a0'+n3.emoji+n3.name+'\u955c\u5934',npcId:n3.id,changes:{friend:6,vinegar:5},pChanges:{'\u804c\u4e1a\u719f\u7ec3\u5ea6':2},riskMod:2,heatMod:6,style:'risky',label:'\u2702\ufe0f\u526a\u8f91'},{text:'\ud83d\udcca\u5206\u6790'+n5.emoji+n5.name+'\u6570\u636e',npcId:n5.id,changes:{friend:1},pChanges:{'\u804c\u4e1a\u719f\u7ec3\u5ea6':4},riskMod:-1,heatMod:1,style:'neutral',label:'\ud83d\udcca\u6570\u636e'},{text:'\ud83e\udd1d\u4e0e'+n4.emoji+n4.name+'\u6c9f\u901a',npcId:n4.id,changes:{friend:5},pChanges:{'\u804c\u573a\u664b\u5347\u503c':3},riskMod:0,heatMod:0,style:'warm',label:'\ud83e\udd1d\u6c9f\u901a'},{text:'\ud83c\udfac\u7ed9'+n6.emoji+n6.name+'\u673a\u4f1a',npcId:n6.id,changes:{friend:7},pChanges:{'\u804c\u4e1a\u719f\u7ec3\u5ea6':2},riskMod:1,heatMod:3,style:'warm',label:'\ud83c\udfa5\u7b56\u5212'},{text:'\ud83d\udcf1\u6536\u96c6'+n2.emoji+n2.name+'\u53cd\u9988',npcId:n2.id,changes:{friend:0},pChanges:{'\u804c\u4e1a\u719f\u7ec3\u5ea6':2},riskMod:0,heatMod:2,style:'neutral',label:'\ud83d\udcca\u6570\u636e'});}else if(trackType==='\u524d\u7ebf\u7ad9\u59d0'){const target=gameState.masterName!=='\u4e3b\u63a7'?npcs.find(function(n){return n.name===gameState.masterName;}):null;options.push({text:target?'\ud83d\udcf8\u62cd'+target.emoji+target.name+'\u76f4\u62cd':'\ud83d\udcf8\u62cd\u8def\u900f',npcId:target?target.id:n1.id,changes:{friend:0},pChanges:{'\u6838\u5fc3\u4ea7\u51fa\u80fd\u7ea7':4},riskMod:2,heatMod:8,style:'neutral',label:'\ud83d\udcf8\u62cd\u6444'},{text:'\ud83e\udd1d\u4e0e\u540c\u884c\u7ad9\u59d0\u4ea4\u6d41',npcId:n2.id,changes:{friend:0},pChanges:{'\u7ad9\u5b50\u5f71\u54cd\u529b':2,'\u996d\u5708\u5185\u8ba7\u503c':-2},riskMod:0,heatMod:1,style:'warm',label:'\ud83e\udd1d\u540c\u884c'},{text:'\ud83d\udcca\u4e0e\u6570\u636e\u7ec4\u5206\u6790\u8d8b\u52bf',npcId:n3.id,changes:{friend:0},pChanges:{'\u7ad9\u5b50\u5f71\u54cd\u529b':3},riskMod:0,heatMod:1,style:'neutral',label:'\ud83d\udcca\u6570\u636e'},{text:'\ud83d\udc8c\u51c6\u5907\u5e94\u63f4\u793c\u7269',npcId:n4.id,changes:{friend:0},pChanges:{'\u7ad9\u5b50\u5f71\u54cd\u529b':1},riskMod:1,heatMod:2,style:'warm',label:'\ud83d\udc8c\u5e94\u63f4'},{text:'\ud83c\udf10\u8d85\u8bdd\u4e92\u52a8',npcId:n5.id,changes:{friend:0},pChanges:{'\u7ad9\u5b50\u5f71\u54cd\u529b':3},riskMod:0,heatMod:5,style:'neutral',label:'\ud83d\udcca\u6570\u636e'},{text:'\ud83e\udd10\u622a\u56fe\u7559\u8bc1',npcId:n6.id,changes:{friend:0},pChanges:{'\u996d\u5708\u5185\u8ba7\u503c':2},riskMod:3,heatMod:4,style:'risky',label:'\ud83d\udc94\u65e5\u5e38'});}else if(trackType==='\u540c\u6821\u540c\u5b66'){options.push({text:'\ud83d\udcac\u7ed9'+n1.emoji+n1.name+'\u53d1\u5fae\u4fe1',npcId:n1.id,changes:{friend:5},pChanges:{'\u6210\u5458\u4fe1\u4efb\u5ea6':3},riskMod:1,heatMod:0,style:'warm',label:'\ud83d\udcac\u5fae\u4fe1'},{text:'\ud83d\udcda\u5e2e'+n2.emoji+n2.name+'\u8865\u4e60',npcId:n2.id,changes:{friend:7},pChanges:{'\u4e3b\u63a7\u4e13\u4e1a\u5c5e\u6027':2},riskMod:0,heatMod:0,style:'warm',label:'\ud83d\udcda\u5b66\u4e1a'},{text:'\ud83c\udfeb\u5076\u9047'+n3.emoji+n3.name,npcId:n3.id,changes:{friend:3},pChanges:{'\u6210\u5458\u4fe1\u4efb\u5ea6':2},riskMod:0,heatMod:1,style:'neutral',label:'\ud83c\udfeb\u5076\u9047'},{text:'\ud83e\udd10\u4fdd\u5b88'+n4.emoji+n4.name+'\u79d8\u5bc6',npcId:n4.id,changes:{friend:4},pChanges:{'\u6210\u5458\u4fe1\u4efb\u5ea6':5},riskMod:-3,heatMod:0,style:'neutral',label:'\ud83e\udd10\u4fdd\u5bc6'},{text:'\ud83c\udf71\u4e0e'+n5.emoji+n5.name+'\u5348\u9910',npcId:n5.id,changes:{friend:4},pChanges:{'\u6210\u5458\u4fe1\u4efb\u5ea6':2},riskMod:0,heatMod:0,style:'warm',label:'\ud83c\udfeb\u5076\u9047'},{text:'\ud83d\udcf1\u5237'+n6.emoji+n6.name+'\u670b\u53cb\u5708',npcId:n6.id,changes:{friend:2},pChanges:{'\u6210\u5458\u4fe1\u4efb\u5ea6':1},riskMod:0,heatMod:0,style:'neutral',label:'\ud83d\udcac\u5fae\u4fe1'});}else if(trackType==='\u6df1\u5ea6\u89c2\u5bdf\u8005'){options.push({text:'\ud83d\uddd3\ufe0f\u6574\u7406\u884c\u7a0b',npcId:n1.id,changes:{friend:0},pChanges:{'\u7981\u5fcc\u638c\u63a7\u5ea6':3},riskMod:-2,heatMod:0,style:'neutral',label:'\ud83d\uddd3\ufe0f\u6574\u7406'},{text:'\ud83d\udcca\u6570\u636e\u5206\u6790',npcId:n2.id,changes:{friend:0},pChanges:{'\u7981\u5fcc\u638c\u63a7\u5ea6':2},riskMod:0,heatMod:1,style:'neutral',label:'\ud83d\udcca\u6570\u636e'},{text:'\ud83e\uddd8\u81ea\u6211\u514b\u5236',npcId:n3.id,changes:{friend:0},pChanges:{'\u7406\u667a\u6d88\u878d\u503c':-8},riskMod:-5,heatMod:-3,style:'warm',label:'\ud83e\uddd8\u514b\u5236'},{text:'\ud83d\udcf8\u5bf9\u6bd4'+n4.emoji+n4.name+'\u8def\u900f',npcId:n4.id,changes:{friend:0},pChanges:{'\u7981\u5fcc\u638c\u63a7\u5ea6':3},riskMod:1,heatMod:0,style:'neutral',label:'\ud83d\udd0d\u5206\u6790'},{text:'\ud83d\udcdd\u8bb0\u5f55'+n5.emoji+n5.name+'\u4e92\u52a8',npcId:n5.id,changes:{friend:0},pChanges:{'\u7981\u5fcc\u638c\u63a7\u5ea6':2},riskMod:1,heatMod:0,style:'neutral',label:'\ud83d\udd0d\u5206\u6790'},{text:'\ud83c\udf10\u8bba\u575b\u6f5c\u6c34',npcId:n6.id,changes:{friend:0},pChanges:{'\u7981\u5fcc\u638c\u63a7\u5ea6':1},riskMod:4,heatMod:5,style:'risky',label:'\ud83d\uddd3\ufe0f\u6574\u7406'});}else if(trackType==='\u73b0\u5f79\u7ec3\u4e60\u751f'){options.push({text:'\ud83d\udcaa\u52a0\u7ec3\u5f31\u9879',npcId:n1.id,changes:{friend:1},pChanges:{Dance:3,Voice:2},riskMod:0,heatMod:1,style:'neutral',label:'\ud83d\udcaa\u8bad\u7ec3'},{text:'\ud83e\udd1d\u5e2e'+n2.emoji+n2.name+'\u7ea0\u6b63\u52a8\u4f5c',npcId:n2.id,changes:{friend:7},pChanges:{'\u4eba\u6c14\u503c':2},riskMod:0,heatMod:2,style:'warm',label:'\ud83e\udd1d\u4e92\u52a9'},{text:'\ud83c\udfa4\u627e\u5bfc\u5e08\u52a0\u8bfe',npcId:n3.id,changes:{friend:0},pChanges:{Voice:4},riskMod:0,heatMod:1,style:'neutral',label:'\ud83d\udcaa\u8bad\u7ec3'},{text:'\ud83e\ude9e\u7ec3\u4e60\u8868\u60c5\u7ba1\u7406',npcId:n4.id,changes:{friend:0},pChanges:{'\u8868\u73b0\u529b':3},riskMod:0,heatMod:0,style:'neutral',label:'\ud83d\udcaa\u8bad\u7ec3'},{text:'\ud83d\udcac\u7ea6'+n5.emoji+n5.name+'\u5929\u53f0\u804a',npcId:n5.id,changes:{friend:6},pChanges:{'\u4eba\u6c14\u503c':1},riskMod:0,heatMod:0,style:'warm',label:'\ud83e\udd1d\u4e92\u52a9'},{text:'\ud83d\udcdd\u8bb0\u5f55\u5bfc\u5e08\u70b9\u8bc4',npcId:n6.id,changes:{friend:0},pChanges:{'\u8868\u73b0\u529b':2},riskMod:0,heatMod:0,style:'neutral',label:'\ud83d\udcaa\u8bad\u7ec3'});const sn=[...pool].sort(function(){return Math.random()-0.5;});const tg=sn.slice(0,4);const hp=[{text:'\u5728\u4e0b\u6b21\u6392\u7ec3\u4e2d\u5360\u636e\u66f4\u9760\u8fd1\u4e2d\u5fc3\u7684\u7ad9\u4f4d',npcId:tg[0].id,changes:{friend:-3,vinegar:6,status:'\u7d27\u7ef7'},pChanges:{'\u8868\u73b0\u529b':3,Dance:2},riskMod:2,heatMod:3,style:'risky',label:'\u2694\ufe0f\u821e\u53f0\u7ade\u4e89'},{text:'\u4e3b\u52a8\u8ba9\u51fa\u526f\u6b4c\u72ec\u955c\u5411'+tg[1].emoji+tg[1].name+'\u793a\u597d',npcId:tg[1].id,changes:{friend:6,vinegar:-3},pChanges:{'\u4eba\u6c14\u503c':-1,'\u8868\u73b0\u529b':2},riskMod:-1,heatMod:-2,style:'warm',label:'\u2694\ufe0f\u821e\u53f0\u7ade\u4e89'},{text:'\u7528\u773c\u795e\u5411'+tg[2].emoji+tg[2].name+'\u4f20\u9012\u65e0\u58f0\u6311\u6218',npcId:tg[2].id,changes:{friend:-1,vinegar:5},pChanges:{'\u8868\u73b0\u529b':2},riskMod:1,heatMod:1,style:'infiltration',label:'\u2694\ufe0f\u821e\u53f0\u7ade\u4e89'},{text:'\u5de7\u5999\u8c03\u6574\u7fa4\u821e\u4f4d\u7f6e\u66f4\u9760\u8fd1\u524d\u6392',npcId:tg[3].id,changes:{friend:0,vinegar:3},pChanges:{Dance:3,'\u8868\u73b0\u529b':1},riskMod:1,heatMod:2,style:'neutral',label:'\u2694\ufe0f\u821e\u53f0\u7ade\u4e89'}];options.push(...hp.sort(function(){return Math.random()-0.5;}).slice(0,4));}if(gameState.trackConfig?.canInfiltrate&&gameState.infiltrationCooldown<=0){options.push({text:'\ud83d\udd0d\u6253\u63a2'+n1.emoji+n1.name+'\u60c5\u62a5',npcId:n1.id,changes:{},pChanges:{},riskMod:0,heatMod:0,style:'infiltration',label:'\ud83d\udd0d\u6253\u63a2',isInfiltration:true});}if(phase.slowMotion&&(phase.id===2||phase.id===6)){options.push({text:'\ud83d\udd25\u534f\u52a9\u821e\u53f0\u76d1\u7763\u8fdb\u884c\u516c\u6f14\u524d\u7684\u6700\u540e\u51c6\u5907\u5de5\u4f5c',npcId:n1.id,changes:{friend:3,vinegar:2},pChanges:{'\u804c\u4e1a\u719f\u7ec3\u5ea6':3},riskMod:2,heatMod:4,style:'infiltration',label:'\ud83d\udd25\u9636\u6bb5\u7279\u4f9b'});}return options;
}

/**
 * 生成新回合
 */
async function generateRound(title, textOverride){
    textOverride = textOverride || '';

    if (gameState.gameEnded) {
        document.getElementById('story-content').innerHTML = '<strong>\ud83c\udfc6 \u7ec8\u5c40</strong>';
        return;
    }

    if (gameState.infiltrationCooldown > 0) gameState.infiltrationCooldown--;
    gameState._roundModalShown = false;
    gameState.roundCount++;
    gameState.selectedOptions = [];

    if (typeof EventEngine !== 'undefined' && EventEngine.tick) { EventEngine.tick(); }

    var optsBox = document.getElementById('options-display');
    if (optsBox) optsBox.replaceChildren();

    var phase = TIMELINE_PHASES[gameState.currentPhaseIndex];
    var trackOptions = generateOptionsForTrack(gameState.identityType, gameState.npcs);
    var storyBox = document.getElementById('story-display');
    var storyContent = document.getElementById('story-content');

    // 本地剧情（兜底）
    var localNarrative = (typeof getSafeNarrative === 'function') ?
        getSafeNarrative(phase, textOverride) : '\u8bad\u7ec3\u7ee7\u7eed\u63a8\u8fdb\uff0c\u65e5\u5e38\u5411\u524d\u6d41\u52a8\u3002';

    // AI 模式：尝试获取 AI 剧情
    if (gameState.isAiMode && gameState.aiConfigured && typeof AIService !== 'undefined') {
        storyBox.className = 'story-box ai-loading';
        storyContent.innerHTML = '<strong>' + escapeHtml(title) + '</strong><br><br>\ud83e\udd16 AI\u6b63\u5728\u4e3a\u4f60\u7f16\u7ec7\u5267\u60c5...';

        var actionNotes = trackOptions.map(function(o) { return o.text; });

        try {
            var aiText = await AIService.plot(actionNotes);
            storyBox.className = 'story-box';
            storyContent.innerHTML = '<strong>' + escapeHtml(title) + '</strong><br><br>' + textToHtml(aiText);
        } catch(e) {
            var errMsg = e.message || String(e);
            if (errMsg.indexOf('401') !== -1) errMsg = 'API Key 无效，请检查密钥';
            else if (errMsg.indexOf('429') !== -1) errMsg = '请求太频繁，请稍后再试';
            else if (errMsg.indexOf('超时') !== -1) errMsg = '网络超时，请检查网络连接';
            else if (errMsg.indexOf('Failed to fetch') !== -1) errMsg = '网络不通，请检查 API 地址';
            else if (errMsg.indexOf('未配置') !== -1) errMsg = '请先填写 API Key';
            else if (errMsg.indexOf('内容为空') !== -1) errMsg = 'AI 返回了空内容，请重试';
            storyBox.className = 'story-box';
            storyContent.innerHTML = '<strong>' + escapeHtml(title) + '</strong><br><br>' +
                '<span style="color:var(--coral-dark);">\u274c ' + escapeHtml(errMsg) + '</span><br><br>' +
                textToHtml(localNarrative);
        }

        // 渲染选项（含重试按钮）
        if (typeof renderAllOptions === 'function') renderAllOptions(optsBox, trackOptions);
        if (typeof updateQuickStats === 'function') updateQuickStats();

        // 添加重试按钮到选项区
        if (optsBox && storyContent.innerHTML.indexOf('\u274c') !== -1) {
            var retryBtn = document.createElement('button');
            retryBtn.className = 'opt-btn special';
            retryBtn.style.cssText = 'text-align:center;font-weight:700;margin-top:6px;';
            retryBtn.textContent = '\ud83d\udd04 \u91cd\u8bd5AI\u751f\u6210\u5267\u60c5';
            retryBtn.addEventListener('click', function() {
                // 重新走 AI 路径（不回退 roundCount）
                storyBox.className = 'story-box ai-loading';
                storyContent.innerHTML = '<strong>' + escapeHtml(title) + '</strong><br><br>\ud83e\udd16 AI\u6b63\u5728\u4e3a\u4f60\u7f16\u7ec7\u5267\u60c5...';
                retryAI(title, trackOptions, phase, storyBox, storyContent, optsBox);
            });
            optsBox.appendChild(retryBtn);
        }
        return;
    }

    // 单机模式：直接渲染本地剧情
    storyBox.className = 'story-box';
    storyContent.innerHTML = '<strong>' + escapeHtml(title) + '</strong><br><br>' + textToHtml(localNarrative);
    if (typeof renderAllOptions === 'function') renderAllOptions(optsBox, trackOptions);
    if (typeof updateQuickStats === 'function') updateQuickStats();
}

/** AI 重试（不增加回合数） */
async function retryAI(title, trackOptions, phase, storyBox, storyContent, optsBox) {
    var localNarrative = (typeof getSafeNarrative === 'function') ?
        getSafeNarrative(phase, '') : '\u8bad\u7ec3\u7ee7\u7eed\u63a8\u8fdb';
    try {
        var actionNotes = trackOptions.map(function(o) { return o.text; });
        var aiText = await AIService.plot(actionNotes);
        storyBox.className = 'story-box';
        storyContent.innerHTML = '<strong>' + escapeHtml(title) + '</strong><br><br>' + textToHtml(aiText);
    } catch(e) {
        var errMsg = e.message || String(e);
        if (errMsg.indexOf('401') !== -1) errMsg = 'API Key 无效';
        else if (errMsg.indexOf('超时') !== -1) errMsg = '网络超时';
        else if (errMsg.indexOf('Failed to fetch') !== -1) errMsg = '网络不通';
        storyBox.className = 'story-box';
        storyContent.innerHTML = '<strong>' + escapeHtml(title) + '</strong><br><br>' +
            '<span style="color:var(--coral-dark);">\u274c \u4ecd\u7136\u5931\u8d25\uff1a' + escapeHtml(errMsg) + '</span><br><br>' +
            textToHtml(localNarrative);
    }
}

function handleInfiltration(npcId){
    const npc=gameState.npcs.find(function(n){return n.id===npcId;});
    if(!npc)return;
    const chance=clamp(0.4+(npc.friend||0)*0.002-getTempDislike(npcId)*0.005,0.1,0.7);
    const success=Math.random()<chance;
    gameState.infiltrationCooldown=success?2:3;
    if(success){
        executeSettlement(npcId,{friend:2},{'\u4fe1\u606f\u83b7\u53d6\u529b':5},2,5);
        addGossip('\u5173\u4e8e'+npc.name,getRandomItem(['\u8bad\u7ec3\u7a81\u7834','\u5173\u7cfb\u5fae\u5999']),'\u6253\u63a2',[npc.name]);
        showToast('\ud83d\udd0d\u6253\u63a2\u6210\u529f\uff01',3000);
    }else{
        addTempDislike(npcId,4);
        executeSettlement(npcId,{vinegar:4},{},5,2);
        showToast('\u26a0\ufe0f\u6253\u63a2\u5931\u8d25',3000);
    }
    setTimeout(function(){advanceTimeAndContinue();},1000);
}

/**
 * Phase 2: 生命周期衰减 — 每回合结束时执行
 * 使用 batch 包裹，所有 NPC tick + world tick 统一处理
 * 条件：游戏已开始（identityType有值）且 non-round-1 的回合之间
 */
function _runLifecycleDecay(){
    if(!gameState.identityType) return;
    if(typeof StatSystem === 'undefined') return;
    var decayResults = null;
    StatSystem.batch(function(){
        // 1. NPC数值向baseline回归（活跃NPC优化扫描）
        decayResults = StatSystem.tickAll();
        // 2. 世界数值衰减（globalHeat/globalRisk）
        StatSystem.tickWorld();
    });
    // DebugMonitor: 衰减日志接管
    if(window.DebugMonitor && DebugMonitor.logDecay && decayResults && decayResults.length > 0){
        var rnd = gameState.roundCount || 0;
        for(var di = 0; di < decayResults.length; di++){
            var dr = decayResults[di];
            if(dr.changes){
                for(var dj = 0; dj < dr.changes.length; dj++){
                    var dc = dr.changes[dj];
                    DebugMonitor.logDecay({npcId:dr.npcId,npcName:dr.npcName,stat:dc.stat,before:dc.oldValue,after:dc.newValue,decay:dc.delta,round:rnd});
                }
            }
        }
    }
    // 3. Phase 4: AI状态机评估（基于最新数值判定状态）
    if(typeof AIStateMachine !== 'undefined'){
        AIStateMachine.tickCooldowns();
        AIStateMachine.evaluateAll();
    }
    // 4. Phase 6: NPC记忆固化（长期记忆→人格印记）
    if(typeof NPCMemory !== 'undefined'){
        NPCMemory.consolidateAll();
    }
    // 5. Phase 3: AI行为系统（NPC自主行为）
    if(typeof AIBehaviorSystem !== 'undefined'){
        AIBehaviorSystem.tickCooldowns();
        AIBehaviorSystem.tick();
    }
    // 6. Phase 8: 关系网络演化（每回合演化+每5回合扫描）
    if(typeof RelationshipEngine !== 'undefined'){
        try {
            RelationshipEngine.tickRelationshipEvolution();
            var currentRound = gameState.roundCount || 0;
            if(currentRound % 5 === 0){
                RelationshipEngine.scanRelationshipNetwork();
            }
        } catch(e){}
    }
    // 7. Phase 5: AI稳定器 — 长期运行保护
    if(typeof AIStabilizer !== 'undefined'){
        AIStabilizer.protectLongRun();
    }
    // 8. Debug: 回合级快照（仅 DEBUG_MODE=true 时激活）
    if(typeof DebugMonitor !== 'undefined'){
        DebugMonitor.onRoundTick();
    }
}

function advanceTimeAndContinue(){
    updateAllAges();
    const dayAdvance=getDayAdvance();
    gameState.date=new Date(gameState.date.getTime()+dayAdvance*24*60*60*1000);
    checkPhaseTransition();
    if(checkGameEnd()){generateRound("\ud83c\udfc6\u7ec8\u5c40","");return;}
    // === Phase 2: 生命周期衰减 ===
    _runLifecycleDecay();
    const phase=TIMELINE_PHASES[gameState.currentPhaseIndex];
    generateRound(phase.emoji+phase.name,getSafeNarrative(phase,''));
}

function submitCustomAction(){
    const text=document.getElementById('custom-action-text').value.trim();
    if(!text)return;
    document.getElementById('custom-action-text').value="";
    executeSettlement(gameState.npcs[0].id,{friend:2},{},1,2);
    advanceTimeAndContinue();
}

function applyVinegarStatus(npc,delta){
    StatSystem.modNpc(npc, 'vinegar', delta, {source:'applyVinegarStatus',type:'statusCheck',reason:'醋意状态同步',system:'game-engine'});
    return false;
}

function activateLove(npc,initialVal){
    if(npc.stats.friend>FRIEND_THRESHOLDS.LOVE_ACTIVATE&&npc.stats.love===0&&Math.random()<0.3){
        StatSystem.setNpcStat(npc, 'love', initialVal, {source:'activateLove',type:'thresholdCheck',reason:'好感破60激活恋爱线',system:'game-engine'});
        return true;
    }
    return false;
}

function executeSettlement(npcId,npcChanges,pChanges,riskMod,heatMod,reason){
    reason = reason || '';
    gameState.roundChanges=[];
    const npc=gameState.npcs.find(function(n){return n.id===npcId;});
    if(npc){
        // [StatSystem] 批量追踪 NPC 变更（双写模式）
        if(typeof StatSystem !== 'undefined' && npcChanges){
            StatSystem.modNpcBatch(npc, npcChanges, {source:'executeSettlement',type:'settlement',reason:reason||'剧情结算'});
        }
        for(const k in npcChanges){
            if(k==='status'){npc.status=npcChanges[k];continue;}
            // [修复1] 写 npc.stats，读 npc.stats
            const oldVal=npc.stats[k]||0;
            const change=clamp(npcChanges[k],-8,8);
            npc.stats[k]=clamp(oldVal+change,0,100);
            if(change!==0){
                const label=k==='friend'?'\u597d\u611f':k==='vinegar'?'\u918b\u610f':k;
                gameState.roundChanges.push({type:'npc',name:npc.name,emoji:npc.emoji,detail:label+':'+oldVal+'\u2192'+npc[k]+'('+(change>=0?'+':'')+change+')',reason:reason||'\u5267\u60c5\u53d1\u5c55'});
            }
        }
        if(activateLove(npc,Math.floor(Math.random()*15)+5)){
            gameState.roundChanges.push({type:'special',name:npc.name,emoji:npc.emoji,detail:'\ud83d\udc95\u604b\u7231\u7ebf\u6fc0\u6d3b',reason:'\u597d\u611f\u7a81\u783460'});
            showToast('\ud83d\udc95\u4e0e'+npc.emoji+npc.name+'\u597d\u611f\u783460\uff0c\u604b\u7231\u7ebf\u6fc0\u6d3b\uff01',3500);
        }
        if(applyVinegarStatus(npc,0)){
            gameState.roundChanges.push({type:'special',name:npc.name,emoji:npc.emoji,detail:'\u26a0\ufe0f\u918b\u610f\u8fc7\u9ad8\uff0c\u8fdb\u5165\u5185\u8017\u72b6\u6001',reason:'\u918b\u610f\u8d85\u8fc750'});
        }
    }
    for(const k in pChanges){
        if(k in gameState.playerAttributes){
            const oldVal=gameState.playerAttributes[k]||0;
            const change=pChanges[k]||0;
            gameState.playerAttributes[k]=clamp(oldVal+change,0,100);
            // [StatSystem] 追踪玩家属性变更
            if(typeof StatSystem !== 'undefined') StatSystem.modPlayer(k, change, {source:'executeSettlement',type:'settlement',reason:'玩家行动'});
            if(change!==0){
                gameState.roundChanges.push({type:'player',name:'\u4e3b\u63a7',emoji:'\ud83c\udfad',detail:k+':'+oldVal+'\u2192'+gameState.playerAttributes[k]+'('+(change>=0?'+':'')+change+')',reason:'\u884c\u52a8\u7ed3\u679c'});
            }
        }
    }
    gameState.globalRisk=clamp(gameState.globalRisk+(riskMod||0),0,100);
    gameState.globalHeat=clamp(gameState.globalHeat+(heatMod||0),0,100);
    // [StatSystem] 追踪世界数值变更
    if(typeof StatSystem !== 'undefined'){
        if(riskMod) StatSystem.modWorld('globalRisk', riskMod, {source:'executeSettlement',type:'settlement',reason:reason||'剧情结算'});
        if(heatMod) StatSystem.modWorld('globalHeat', heatMod, {source:'executeSettlement',type:'settlement',reason:reason||'剧情结算'});
    }
    updateDerivedWorldState(riskMod,heatMod);
    if(gameState.identityType==='\u73b0\u5f79\u7ec3\u4e60\u751f'&&gameState.masterNpcId){
        const mn=gameState.npcs.find(function(n){return n.id===gameState.masterNpcId;});
        if(mn){
            mn.voice=gameState.playerAttributes['Voice']||mn.voice;
            mn.dance=gameState.playerAttributes['Dance']||mn.dance;
            mn.rap=gameState.playerAttributes['Rap']||mn.rap;
            mn.expr=gameState.playerAttributes['\u8868\u73b0\u529b']||mn.expr;
            var popAttr = gameState.playerAttributes['\u4eba\u6c14\u503c'];
            if(popAttr !== undefined && popAttr !== null) StatSystem.setNpcStat(mn, 'popularity', popAttr, {source:'executeSettlement',type:'settlement',reason:'主角人气同步',system:'game-engine'});
        }
    }
    const allChanges=[...gameState.roundChanges];
    const summaryText=allChanges.length>0?allChanges.map(function(c){return c.emoji+c.name+':'+(c.detail.split(':')[1]||c.detail);}).join('\uff1b'):'\u65e0\u663e\u8457\u53d8\u5316';
    gameState.eventLog.push({round:gameState.roundCount,date:gameState.date.toLocaleDateString('zh-CN'),phase:TIMELINE_PHASES[gameState.currentPhaseIndex].name,summary:summaryText,fullText:document.getElementById('story-content')?.innerText||'',changes:allChanges});
    if(gameState.eventLog.length>80){gameState.eventLog.shift();}
    // Phase 6: NPC长期记忆 — 从变更中自动记录
    if(typeof NPCMemory !== 'undefined' && npc && allChanges.length > 0){
        NPCMemory.autoRecordFromChanges(npc, allChanges, reason || '');
    }
    updateUI();
    if(!gameState._roundModalShown&&gameState.roundCount>=2){
        gameState._roundModalShown=true;
        setTimeout(function(){showRoundChangesModal();},500);
    }
}

function showRoundChangesModal(){
    if(gameState.roundChanges.length===0)return;
    let h='<div style="font-weight:700;color:var(--pink-dark);margin-bottom:6px;">\ud83d\udcca \u7b2c'+gameState.roundCount+'\u8f6e \u00b7 \u6570\u503c\u53d8\u5316\u62a5\u544a</div>';
    h+='<div style="max-height:45vh;overflow-y:auto;font-size:10px;line-height:1.8;">';
    const groups={npc:{title:'\ud83d\udc65 NPC\u5173\u7cfb\u53d8\u5316',items:[]},player:{title:'\ud83c\udfad \u4e3b\u63a7\u5c5e\u6027\u53d8\u5316',items:[]},special:{title:'\u26a1 \u7279\u6b8a\u4e8b\u4ef6\u89e6\u53d1',items:[]}};
    gameState.roundChanges.forEach(function(c){if(groups[c.type])groups[c.type].items.push(c);});
    let hasContent=false;
    for(const[key,group]of Object.entries(groups)){
        if(group.items.length>0){
            hasContent=true;
            h+='<div style="font-weight:700;color:var(--lavender-dark);margin-top:6px;border-bottom:1px solid #f0e0ec;">'+group.title+'</div>';
            group.items.forEach(function(item,i){
                const isPositive=item.detail.includes('+')&&!item.detail.includes('\u98ce\u9669')&&!item.detail.includes('\u918b\u610f');
                const isNegative=item.detail.includes('\u26a0\ufe0f')||item.detail.includes('\u5185\u8017');
                const color=isPositive?'var(--mint-dark)':isNegative?'var(--coral-dark)':'var(--text)';
                h+='<div style="color:'+color+';padding:3px 0 3px 8px;font-size:9px;">'+(i+1)+'. '+escapeHtml(item.emoji)+' <strong>'+escapeHtml(item.name)+'</strong>\uff1a'+escapeHtml(item.detail)+(item.reason?'<br><span style="color:var(--text-light);padding-left:16px;">\u21b3 \u539f\u56e0\uff1a'+escapeHtml(item.reason)+'</span>':'')+'</div>';
            });
        }
    }
    if(!hasContent){h+='<div style="text-align:center;color:var(--text-light);padding:20px;">\u672c\u8f6e\u65e0\u663e\u8457\u6570\u503c\u53d8\u5316</div>';}
    h+='</div>';
    h+='<div style="font-size:8px;color:var(--text-light);margin-top:6px;">\ud83d\udca1 \u6570\u503c\u53d8\u5316\u57fa\u4e8e\u4f60\u7684\u884c\u52a8\u9009\u62e9\u548c\u5267\u60c5\u53d1\u5c55</div>';
    h+='<button class="opt-btn neutral" style="margin-top:8px;text-align:center;" data-action="closeModal">\u2705 \u786e\u8ba4\u5e76\u7ee7\u7eed</button>';
    openModal('\ud83d\udcca \u53d8\u5316\u62a5\u544a',h);
}

function executeQuickAction(type){
    if(!gameState.identityType)return;
    let desc='';let actionFn=null;
    if(type==='online_traffic'){desc='\ud83d\udcf1\u7ebf\u4e0a\u64cd\u76d8';actionFn=function(){var oldH=gameState.globalHeat;gameState.globalHeat=clamp(oldH+5,0,100);if(typeof StatSystem!=='undefined')StatSystem.modWorld('globalHeat',5,{source:'quickAction',type:'action',reason:'线上操盘'});return'\ud83d\udcf1\u70ed\u5ea6+5';};}
    else if(type==='resource_exchange'){desc='\ud83e\udd1d\u8d44\u6e90\u7f6e\u6362';actionFn=function(){const c=gameState.gossipLog.filter(function(g){return g.confirmed;});if(!c.length)return'\u274c\u65e0\u60c5\u62a5';var oldR=gameState.globalRisk;gameState.globalRisk=clamp(oldR+3,0,100);if(typeof StatSystem!=='undefined')StatSystem.modWorld('globalRisk',3,{source:'quickAction',type:'action',reason:'资源置换'});return'\ud83e\udd1d\u98ce\u9669+3';};}
    else if(type==='intel_share'){desc='\ud83d\udce1\u60c5\u62a5\u5171\u4eab';actionFn=function(){const c=gameState.gossipLog.filter(function(g){return g.confirmed;});if(!c.length)return'\u274c\u65e0\u60c5\u62a5';addGossip('\u4ea4\u6362\u60c5\u62a5','\u65b0\u60c5\u62a5','\u5171\u4eab',[]);return'\ud83d\udce1\u83b7\u5f97\u65b0\u60c5\u62a5';};}
    else if(type==='pr_plan'){desc='\ud83d\udee1\ufe0f\u516c\u5173\u9884\u6848';actionFn=function(){var oldH=gameState.globalHeat;gameState.globalHeat=clamp(oldH-8,0,100);if(typeof StatSystem!=='undefined')StatSystem.modWorld('globalHeat',-8,{source:'quickAction',type:'action',reason:'公关预案'});return'\ud83d\udee1\ufe0f\u70ed\u5ea6-8';};}
    let h=desc;
    h+='<br><br><button class="btn-sm btn-pink" data-action="executeConfirmedAction">\u2705\u786e\u8ba4</button>';
    openModal('\u26a1\u5feb\u6377\u884c\u52a8',h);
    window._pendingAction=actionFn;
}

function executeConfirmedAction(){
    if(!window._pendingAction)return;
    const r=window._pendingAction();
    closeModal(document.querySelector('.modal-overlay'));
    if(r.startsWith('\u274c')){showToast(r,2500);return;}
    renderTopBar();updateQuickStats();
    openModal('\u26a1\u7ed3\u679c','<div>'+escapeHtml(r)+'</div><button class="opt-btn neutral" data-action="closeModal">\u5173\u95ed</button>');
}
