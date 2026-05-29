// === js/events/fansite/index.js — 站姐路线事件 ===
EventRegistry.registerAll([
    {
        id: 'fansite_photo_direct',
        title: '拍直拍/路透',
        tags: ['routine', 'fansite', 'photography'],
        trackTypes: ['前线站姐'],
        rarity: 'common', cooldown: 0, label: '📸拍摄',
        weight: function(ctx){ return 55; },
        execute: function(ctx, npcs){
            var target = ctx.masterName !== '主控' ? npcs.find(function(n){ return n.name === ctx.masterName; }) : null;
            var n = target || npcs[0];
            return { text: target ? ('📸拍' + target.emoji + target.name + '直拍') : '📸拍路透', npcId: n.id, changes: {friend:0}, pChanges: {'核心产出能级':4}, riskMod:2, heatMod:8, style:'neutral' };
        }
    },
    {
        id: 'fansite_peer_chat',
        title: '同行交流',
        tags: ['social', 'fansite'],
        trackTypes: ['前线站姐'],
        rarity: 'common', cooldown: 0, label: '🤝同行',
        weight: function(ctx){ return 45; },
        execute: function(ctx, npcs){
            var n = npcs[1] || npcs[0];
            return { text: '🤝与同行站姐交流', npcId: n.id, changes: {friend:0}, pChanges: {'站子影响力':2, '饭圈内讧值':-2}, riskMod:0, heatMod:1, style:'warm' };
        }
    },
    {
        id: 'fansite_data_trend',
        title: '数据分析',
        tags: ['routine', 'fansite'],
        trackTypes: ['前线站姐'],
        rarity: 'common', cooldown: 0, label: '📊数据',
        weight: function(ctx){ return 45; },
        execute: function(ctx, npcs){
            var n = npcs[2] || npcs[0];
            return { text: '📊与数据组分析趋势', npcId: n.id, changes: {friend:0}, pChanges: {'站子影响力':3}, riskMod:0, heatMod:1, style:'neutral' };
        }
    },
    {
        id: 'fansite_gift_prep',
        title: '应援礼物',
        tags: ['care', 'fansite'],
        trackTypes: ['前线站姐'],
        rarity: 'uncommon', cooldown: 1, label: '💌应援',
        weight: function(ctx){ return 35; },
        execute: function(ctx, npcs){
            var n = npcs[3] || npcs[0];
            return { text: '💌准备应援礼物', npcId: n.id, changes: {friend:0}, pChanges: {'站子影响力':1}, riskMod:1, heatMod:2, style:'warm' };
        }
    },
    {
        id: 'fansite_superchat',
        title: '超话互动',
        tags: ['routine', 'fansite', 'social'],
        trackTypes: ['前线站姐'],
        rarity: 'common', cooldown: 0, label: '📊数据',
        weight: function(ctx){ return 50; },
        execute: function(ctx, npcs){
            var n = npcs[4] || npcs[0];
            return { text: '🌐超话互动', npcId: n.id, changes: {friend:0}, pChanges: {'站子影响力':3}, riskMod:0, heatMod:5, style:'neutral' };
        }
    },
    {
        id: 'fansite_screenshot',
        title: '截图留证',
        tags: ['risky', 'fansite', 'crisis'],
        trackTypes: ['前线站姐'],
        rarity: 'uncommon', cooldown: 2, label: '💔日常',
        weight: function(ctx){ return ctx.globalRisk > 30 ? 40 : 25; },
        execute: function(ctx, npcs){
            var n = npcs[5] || npcs[0];
            return { text: '🤐截图留证', npcId: n.id, changes: {friend:0}, pChanges: {'饭圈内讧值':2}, riskMod:3, heatMod:4, style:'risky' };
        }
    }
]);
