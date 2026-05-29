// === js/events/school/index.js — 同学路线事件 ===
EventRegistry.registerAll([
    {
        id: 'school_wechat',
        title: '发微信',
        tags: ['social', 'school', 'routine'],
        trackTypes: ['同校同学'],
        rarity: 'common', cooldown: 0, label: '💬微信',
        weight: function(ctx){ return 55; },
        execute: function(ctx, npcs){
            var n = npcs[0];
            return { text: '💬给' + n.emoji + n.name + '发微信', npcId: n.id, changes: {friend:5}, pChanges: {'成员信任度':3}, riskMod:1, heatMod:0, style:'warm' };
        }
    },
    {
        id: 'school_tutor',
        title: '补习',
        tags: ['care', 'school'],
        trackTypes: ['同校同学'],
        rarity: 'uncommon', cooldown: 1, label: '📚学业',
        weight: function(ctx){ return 40; },
        execute: function(ctx, npcs){
            var n = npcs[1] || npcs[0];
            return { text: '📚帮' + n.emoji + n.name + '补习', npcId: n.id, changes: {friend:7}, pChanges: {'主控专业属性':2}, riskMod:0, heatMod:0, style:'warm' };
        }
    },
    {
        id: 'school_encounter',
        title: '偶遇',
        tags: ['social', 'school', 'routine'],
        trackTypes: ['同校同学'],
        rarity: 'common', cooldown: 0, label: '🏫偶遇',
        weight: function(ctx){ return 50; },
        execute: function(ctx, npcs){
            var n = npcs[2] || npcs[0];
            return { text: '🏫偶遇' + n.emoji + n.name, npcId: n.id, changes: {friend:3}, pChanges: {'成员信任度':2}, riskMod:0, heatMod:1, style:'neutral' };
        }
    },
    {
        id: 'school_secret',
        title: '保守秘密',
        tags: ['social', 'school', 'trust'],
        trackTypes: ['同校同学'],
        rarity: 'uncommon', cooldown: 2, label: '🤐保密',
        weight: function(ctx){ return 35; },
        execute: function(ctx, npcs){
            var n = npcs[3] || npcs[0];
            return { text: '🤐保守' + n.emoji + n.name + '秘密', npcId: n.id, changes: {friend:4}, pChanges: {'成员信任度':5}, riskMod:-3, heatMod:0, style:'neutral' };
        }
    },
    {
        id: 'school_lunch',
        title: '午餐',
        tags: ['social', 'school', 'routine'],
        trackTypes: ['同校同学'],
        rarity: 'common', cooldown: 0, label: '🏫偶遇',
        weight: function(ctx){ return 45; },
        execute: function(ctx, npcs){
            var n = npcs[4] || npcs[0];
            return { text: '🍱与' + n.emoji + n.name + '午餐', npcId: n.id, changes: {friend:4}, pChanges: {'成员信任度':2}, riskMod:0, heatMod:0, style:'warm' };
        }
    },
    {
        id: 'school_moments',
        title: '刷朋友圈',
        tags: ['social', 'school', 'routine'],
        trackTypes: ['同校同学'],
        rarity: 'common', cooldown: 0, label: '💬微信',
        weight: function(ctx){ return 40; },
        execute: function(ctx, npcs){
            var n = npcs[5] || npcs[0];
            return { text: '📱刷' + n.emoji + n.name + '朋友圈', npcId: n.id, changes: {friend:2}, pChanges: {'成员信任度':1}, riskMod:0, heatMod:0, style:'neutral' };
        }
    }
]);
