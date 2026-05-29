// === js/events/trainee/index.js — 练习生路线事件 ===
EventRegistry.registerAll([
    {
        id: 'trainee_training_extra',
        title: '加练弱项',
        eventType: 'E02',  // Phase 3
        tags: ['training', 'trainee', 'routine'],
        trackTypes: ['现役练习生'],
        rarity: 'common',
        cooldown: 0,
        label: '💪训练',
        condition: function(ctx){ return true; },
        weight: function(ctx){ return 55; },
        execute: function(ctx, npcs){
            var n = npcs[0];
            return { text: '💪加练弱项', npcId: n.id, changes: {friend:1}, pChanges: {Dance:3, Voice:2}, riskMod:0, heatMod:1, style:'neutral' };
        }
    },
    {
        id: 'trainee_training_help',
        title: '互助纠正',
        tags: ['training', 'trainee', 'social'],
        trackTypes: ['现役练习生'],
        rarity: 'common',
        cooldown: 1,
        label: '🤝互助',
        condition: function(ctx){ return ctx.npcs.length >= 2; },
        weight: function(ctx){ return ctx.globalRisk < 40 ? 55 : 35; },
        execute: function(ctx, npcs){
            var n = npcs[1] || npcs[0];
            return { text: '🤝帮' + n.emoji + n.name + '纠正动作', npcId: n.id, changes: {friend:7}, pChanges: {'人气值':2}, riskMod:0, heatMod:2, style:'warm' };
        }
    },
    {
        id: 'trainee_training_vocal',
        title: '找导师加课',
        tags: ['training', 'trainee', 'routine'],
        trackTypes: ['现役练习生'],
        rarity: 'common',
        cooldown: 0,
        label: '💪训练',
        weight: function(ctx){ return 50; },
        execute: function(ctx, npcs){
            var n = npcs[2] || npcs[0];
            return { text: '🎤找导师加课', npcId: n.id, changes: {friend:0}, pChanges: {Voice:4}, riskMod:0, heatMod:1, style:'neutral' };
        }
    },
    {
        id: 'trainee_training_express',
        title: '表情管理',
        tags: ['training', 'trainee', 'routine'],
        trackTypes: ['现役练习生'],
        rarity: 'common',
        cooldown: 0,
        label: '💪训练',
        weight: function(ctx){ return 50; },
        execute: function(ctx, npcs){
            var n = npcs[3] || npcs[0];
            return { text: '🪞练习表情管理', npcId: n.id, changes: {friend:0}, pChanges: {'表现力':3}, riskMod:0, heatMod:0, style:'neutral' };
        }
    },
    {
        id: 'trainee_social_rooftop',
        title: '天台谈心',
        tags: ['social', 'trainee', 'warm'],
        trackTypes: ['现役练习生'],
        rarity: 'uncommon',
        cooldown: 2,
        label: '🤝互助',
        condition: function(ctx){ return ctx.npcs.length >= 5; },
        weight: function(ctx){ return 40; },
        execute: function(ctx, npcs){
            var n = npcs[4] || npcs[0];
            return { text: '💬约' + n.emoji + n.name + '天台聊', npcId: n.id, changes: {friend:6}, pChanges: {'人气值':1}, riskMod:0, heatMod:0, style:'warm' };
        }
    },
    {
        id: 'trainee_training_notes',
        title: '记录导师点评',
        tags: ['training', 'trainee', 'routine'],
        trackTypes: ['现役练习生'],
        rarity: 'common',
        cooldown: 0,
        label: '💪训练',
        weight: function(ctx){ return 45; },
        execute: function(ctx, npcs){
            var n = npcs[5] || npcs[0];
            return { text: '📝记录导师点评', npcId: n.id, changes: {friend:0}, pChanges: {'表现力':2}, riskMod:0, heatMod:0, style:'neutral' };
        }
    },
    // ---- 舞台竞争 (4个) ----
    {
        id: 'trainee_comp_center',
        title: '占据中心站位',
        tags: ['competition', 'trainee', 'risky', 'intense'],
        trackTypes: ['现役练习生'],
        rarity: 'uncommon',
        cooldown: 2,
        label: '⚔️舞台竞争',
        weight: function(ctx){ return ctx.isSlowMotion ? 50 : 35; },
        execute: function(ctx, npcs){
            var n = npcs[0];
            return { text: '在下次排练中占据更靠近中心的站位', npcId: n.id, changes: {friend:-3, vinegar:6, status:'紧绷'}, pChanges: {'表现力':3, Dance:2}, riskMod:2, heatMod:3, style:'risky' };
        }
    },
    {
        id: 'trainee_comp_yield',
        title: '让出独镜示好',
        tags: ['competition', 'trainee', 'warm'],
        trackTypes: ['现役练习生'],
        rarity: 'uncommon',
        cooldown: 2,
        label: '⚔️舞台竞争',
        weight: function(ctx){ return 30; },
        execute: function(ctx, npcs){
            var n = npcs[1] || npcs[0];
            return { text: '主动让出副歌独镜向' + n.emoji + n.name + '示好', npcId: n.id, changes: {friend:6, vinegar:-3}, pChanges: {'人气值':-1, '表现力':2}, riskMod:-1, heatMod:-2, style:'warm' };
        }
    },
    {
        id: 'trainee_comp_eyechallenge',
        title: '无声挑战',
        tags: ['competition', 'trainee', 'infiltration'],
        trackTypes: ['现役练习生'],
        rarity: 'uncommon',
        cooldown: 2,
        label: '⚔️舞台竞争',
        weight: function(ctx){ return 30; },
        execute: function(ctx, npcs){
            var n = npcs[2] || npcs[0];
            return { text: '用眼神向' + n.emoji + n.name + '传递无声挑战', npcId: n.id, changes: {friend:-1, vinegar:5}, pChanges: {'表现力':2}, riskMod:1, heatMod:1, style:'infiltration' };
        }
    },
    {
        id: 'trainee_comp_frontrow',
        title: '调整群舞位置',
        tags: ['competition', 'trainee'],
        trackTypes: ['现役练习生'],
        rarity: 'uncommon',
        cooldown: 2,
        label: '⚔️舞台竞争',
        weight: function(ctx){ return 30; },
        execute: function(ctx, npcs){
            var n = npcs[3] || npcs[0];
            return { text: '巧妙调整群舞位置更靠近前排', npcId: n.id, changes: {friend:0, vinegar:3}, pChanges: {Dance:3, '表现力':1}, riskMod:1, heatMod:2, style:'neutral' };
        }
    }
]);
