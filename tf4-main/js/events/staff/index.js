// === js/events/staff/index.js — 工作人员路线事件（随行助理 + 物料导演） ===
EventRegistry.registerAll([
    // ---- 随行助理 ----
    {
        id: 'staff_asst_schedule',
        title: '核对日程',
        tags: ['routine', 'staff', 'assistant'],
        trackTypes: ['随行助理'],
        rarity: 'common', cooldown: 0, label: '📋工作',
        weight: function(ctx){ return 55; },
        execute: function(ctx, npcs){
            var a = npcs[0], b = npcs[1] || npcs[0];
            return { text: '📋核对' + a.emoji + a.name + '和' + b.emoji + b.name + '的日程', npcId: a.id, changes: {friend:2}, pChanges: {'职业熟练度':3}, riskMod:-1, heatMod:0, style:'neutral' };
        }
    },
    {
        id: 'staff_asst_nightsnack',
        title: '留夜宵',
        tags: ['care', 'staff', 'assistant', 'risky'],
        trackTypes: ['随行助理'],
        rarity: 'uncommon', cooldown: 1, label: '🫂关怀',
        weight: function(ctx){ return 40; },
        execute: function(ctx, npcs){
            var n = npcs[4] || npcs[0];
            return { text: '🫂给' + n.emoji + n.name + '留夜宵', npcId: n.id, changes: {friend:8}, pChanges: {'违规偏袒值':3}, riskMod:3, heatMod:0, style:'warm' };
        }
    },
    {
        id: 'staff_asst_chat',
        title: '闲聊',
        tags: ['social', 'staff', 'assistant'],
        trackTypes: ['随行助理'],
        rarity: 'common', cooldown: 0, label: '☕社交',
        weight: function(ctx){ return 50; },
        execute: function(ctx, npcs){
            var n = npcs[2] || npcs[0];
            return { text: '☕与' + n.emoji + n.name + '闲聊', npcId: n.id, changes: {friend:3}, pChanges: {'职业熟练度':1}, riskMod:0, heatMod:0, style:'warm' };
        }
    },
    {
        id: 'staff_asst_medkit',
        title: '备药',
        tags: ['care', 'staff', 'assistant'],
        trackTypes: ['随行助理'],
        rarity: 'uncommon', cooldown: 1, label: '🫂关怀',
        weight: function(ctx){ return 35; },
        execute: function(ctx, npcs){
            var n = npcs[5] || npcs[0];
            return { text: '🩹帮' + n.emoji + n.name + '备药', npcId: n.id, changes: {friend:5}, pChanges: {'违规偏袒值':2}, riskMod:1, heatMod:0, style:'warm' };
        }
    },
    {
        id: 'staff_asst_record',
        title: '记录状态',
        tags: ['routine', 'staff', 'assistant'],
        trackTypes: ['随行助理'],
        rarity: 'common', cooldown: 0, label: '📋工作',
        weight: function(ctx){ return 45; },
        execute: function(ctx, npcs){
            var n = npcs[3] || npcs[0];
            return { text: '📝记录' + n.emoji + n.name + '状态', npcId: n.id, changes: {friend:1}, pChanges: {'职业熟练度':2}, riskMod:-2, heatMod:0, style:'neutral' };
        }
    },
    {
        id: 'staff_asst_discuss',
        title: '讨论练习生',
        tags: ['social', 'staff', 'assistant'],
        trackTypes: ['随行助理'],
        rarity: 'common', cooldown: 0, label: '☕社交',
        weight: function(ctx){ return 40; },
        execute: function(ctx, npcs){
            var n = npcs[1] || npcs[0];
            return { text: '💬讨论' + n.emoji + n.name, npcId: n.id, changes: {friend:0}, pChanges: {'职场晋升值':2}, riskMod:1, heatMod:1, style:'neutral' };
        }
    },

    // ---- 物料导演 ----
    {
        id: 'staff_dir_plan',
        title: '策划主题',
        tags: ['routine', 'staff', 'director'],
        trackTypes: ['物料导演'],
        rarity: 'common', cooldown: 0, label: '🎥策划',
        weight: function(ctx){ return 50; },
        execute: function(ctx, npcs){
            var n = npcs[0];
            return { text: '🎥策划' + n.emoji + n.name + '主题', npcId: n.id, changes: {friend:4}, pChanges: {'职业熟练度':3}, riskMod:1, heatMod:5, style:'neutral' };
        }
    },
    {
        id: 'staff_dir_camera',
        title: '增加镜头',
        tags: ['risky', 'staff', 'director', 'cp'],
        trackTypes: ['物料导演'],
        rarity: 'uncommon', cooldown: 1, label: '✂️剪辑',
        weight: function(ctx){ return ctx.globalHeat > 40 ? 50 : 35; },
        execute: function(ctx, npcs){
            var n = npcs[2] || npcs[0];
            return { text: '✂️增加' + n.emoji + n.name + '镜头', npcId: n.id, changes: {friend:6, vinegar:5}, pChanges: {'职业熟练度':2}, riskMod:2, heatMod:6, style:'risky' };
        }
    },
    {
        id: 'staff_dir_analyze',
        title: '分析数据',
        tags: ['routine', 'staff', 'director'],
        trackTypes: ['物料导演'],
        rarity: 'common', cooldown: 0, label: '📊数据',
        weight: function(ctx){ return 45; },
        execute: function(ctx, npcs){
            var n = npcs[4] || npcs[0];
            return { text: '📊分析' + n.emoji + n.name + '数据', npcId: n.id, changes: {friend:1}, pChanges: {'职业熟练度':4}, riskMod:-1, heatMod:1, style:'neutral' };
        }
    },
    {
        id: 'staff_dir_communicate',
        title: '沟通练习生',
        tags: ['social', 'staff', 'director'],
        trackTypes: ['物料导演'],
        rarity: 'common', cooldown: 0, label: '🤝沟通',
        weight: function(ctx){ return 45; },
        execute: function(ctx, npcs){
            var n = npcs[3] || npcs[0];
            return { text: '🤝与' + n.emoji + n.name + '沟通', npcId: n.id, changes: {friend:5}, pChanges: {'职场晋升值':3}, riskMod:0, heatMod:0, style:'warm' };
        }
    },
    {
        id: 'staff_dir_chance',
        title: '给机会',
        tags: ['care', 'staff', 'director'],
        trackTypes: ['物料导演'],
        rarity: 'uncommon', cooldown: 1, label: '🎥策划',
        weight: function(ctx){ return 35; },
        execute: function(ctx, npcs){
            var n = npcs[5] || npcs[0];
            return { text: '🎬给' + n.emoji + n.name + '机会', npcId: n.id, changes: {friend:7}, pChanges: {'职业熟练度':2}, riskMod:1, heatMod:3, style:'warm' };
        }
    },
    {
        id: 'staff_dir_feedback',
        title: '收集反馈',
        tags: ['routine', 'staff', 'director'],
        trackTypes: ['物料导演'],
        rarity: 'common', cooldown: 0, label: '📊数据',
        weight: function(ctx){ return 40; },
        execute: function(ctx, npcs){
            var n = npcs[1] || npcs[0];
            return { text: '📱收集' + n.emoji + n.name + '反馈', npcId: n.id, changes: {friend:0}, pChanges: {'职业熟练度':2}, riskMod:0, heatMod:2, style:'neutral' };
        }
    }
]);
