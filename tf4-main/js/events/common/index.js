// === js/events/common/index.js — 通用事件（打探 + 阶段特供） ===
EventRegistry.registerAll([
    // ---- 打探（所有具备 canInfiltrate 的赛道） ----
    {
        id: 'common_infiltration',
        title: '打探情报',
        eventType: 'E01',  // Phase 3: 主控互动型
        tags: ['infiltration', 'risky'],
        trackTypes: ['all'],
        rarity: 'uncommon', cooldown: 3, label: '🔍打探',
        condition: function(ctx){
            var cfg = ctx.trackConfig;
            return cfg && cfg.canInfiltrate && ctx.infiltrationCooldown <= 0;
        },
        weight: function(ctx){ return ctx.globalRisk < 50 ? 40 : 25; },
        execute: function(ctx, npcs){
            var n = npcs[0];
            return { text: '🔍打探' + n.emoji + n.name + '情报', npcId: n.id, changes: {}, pChanges: {}, riskMod:0, heatMod:0, style:'infiltration', isInfiltration:true };
        }
    },

    // ---- 阶段特供：公演准备 ----
    {
        id: 'common_phase_perf_prep',
        title: '公演前最后准备',
        eventType: 'E02',  // Phase 3: 舞台成功/准备型
        tags: ['phase', 'intense'],
        trackTypes: ['all'],
        rarity: 'rare', cooldown: 0, label: '🔥阶段特供',
        phaseIds: [2, 6],  // 暑期集训 + 封闭冲刺
        condition: function(ctx){ return ctx.isSlowMotion && (ctx.phaseId === 2 || ctx.phaseId === 6); },
        weight: function(ctx){ return 60; },
        execute: function(ctx, npcs){
            var n = npcs[0];
            return { text: '🔥协助舞台监督进行公演前的最后准备工作', npcId: n.id, changes: {friend:3, vinegar:2}, pChanges: {'职业熟练度':3}, riskMod:2, heatMod:4, style:'infiltration' };
        }
    },

    // ---- 生日事件 ----
    {
        id: 'common_birthday_event',
        title: '生日企划',
        eventType: 'E01',  // Phase 3: 主控互动型
        tags: ['special', 'birthday', 'warm'],
        trackTypes: ['all'],
        rarity: 'rare', cooldown: 0, label: '🎂生日',
        condition: function(ctx){
            if(typeof checkBirthdayEvents !== 'function') return false;
            var birthdays = checkBirthdayEvents();
            return birthdays && birthdays.length > 0;
        },
        weight: function(ctx){ return 80; },
        execute: function(ctx, npcs){
            if(typeof checkBirthdayEvents !== 'function') return null;
            var birthdays = checkBirthdayEvents();
            if(!birthdays || birthdays.length === 0) return null;
            var bday = birthdays[0];
            return { text: '🎂今天是' + bday.npc.emoji + bday.npc.name + '的生日！送上祝福', npcId: bday.npc.id, changes: {friend:8}, pChanges: {'人气值':2}, riskMod:0, heatMod:5, style:'special' };
        }
    }
]);
