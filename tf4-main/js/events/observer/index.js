// === js/events/observer/index.js — 深度观察者路线事件 ===
EventRegistry.registerAll([
    {
        id: 'observer_schedule',
        title: '整理行程',
        tags: ['routine', 'observer'],
        trackTypes: ['深度观察者'],
        rarity: 'common', cooldown: 0, label: '🗓️整理',
        weight: function(ctx){ return 50; },
        execute: function(ctx, npcs){
            var n = npcs[0];
            return { text: '🗓️整理行程', npcId: n.id, changes: {friend:0}, pChanges: {'禁忌掌控度':3}, riskMod:-2, heatMod:0, style:'neutral' };
        }
    },
    {
        id: 'observer_analysis',
        title: '数据分析',
        tags: ['routine', 'observer'],
        trackTypes: ['深度观察者'],
        rarity: 'common', cooldown: 0, label: '📊数据',
        weight: function(ctx){ return 50; },
        execute: function(ctx, npcs){
            var n = npcs[1] || npcs[0];
            return { text: '📊数据分析', npcId: n.id, changes: {friend:0}, pChanges: {'禁忌掌控度':2}, riskMod:0, heatMod:1, style:'neutral' };
        }
    },
    {
        id: 'observer_restraint',
        title: '自我克制',
        tags: ['care', 'observer', 'safe'],
        trackTypes: ['深度观察者'],
        rarity: 'uncommon', cooldown: 2, label: '🧘克制',
        weight: function(ctx){ return ctx.globalRisk > 40 ? 55 : 35; },
        execute: function(ctx, npcs){
            var n = npcs[2] || npcs[0];
            return { text: '🧘自我克制', npcId: n.id, changes: {friend:0}, pChanges: {'理智消融值':-8}, riskMod:-5, heatMod:-3, style:'warm' };
        }
    },
    {
        id: 'observer_compare',
        title: '对比路透',
        tags: ['routine', 'observer'],
        trackTypes: ['深度观察者'],
        rarity: 'common', cooldown: 0, label: '🔍分析',
        weight: function(ctx){ return 45; },
        execute: function(ctx, npcs){
            var n = npcs[3] || npcs[0];
            return { text: '📸对比' + n.emoji + n.name + '路透', npcId: n.id, changes: {friend:0}, pChanges: {'禁忌掌控度':3}, riskMod:1, heatMod:0, style:'neutral' };
        }
    },
    {
        id: 'observer_record_interaction',
        title: '记录互动',
        tags: ['routine', 'observer'],
        trackTypes: ['深度观察者'],
        rarity: 'common', cooldown: 0, label: '🔍分析',
        weight: function(ctx){ return 45; },
        execute: function(ctx, npcs){
            var n = npcs[4] || npcs[0];
            return { text: '📝记录' + n.emoji + n.name + '互动', npcId: n.id, changes: {friend:0}, pChanges: {'禁忌掌控度':2}, riskMod:1, heatMod:0, style:'neutral' };
        }
    },
    {
        id: 'observer_forum_dive',
        title: '论坛潜水',
        tags: ['risky', 'observer', 'crisis'],
        trackTypes: ['深度观察者'],
        rarity: 'uncommon', cooldown: 1, label: '🗓️整理',
        weight: function(ctx){ return ctx.globalHeat > 40 ? 45 : 30; },
        execute: function(ctx, npcs){
            var n = npcs[5] || npcs[0];
            return { text: '🌐论坛潜水', npcId: n.id, changes: {friend:0}, pChanges: {'禁忌掌控度':1}, riskMod:4, heatMod:5, style:'risky' };
        }
    }
]);
