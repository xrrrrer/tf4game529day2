// === js/events/cp/index.js — CP/关系事件链 ===
EventRegistry.registerAll([
    // ---- CP 事件链（3步） ----
    {
        id: 'cp_chain_1_glance',
        title: '眼神交汇',
        tags: ['cp', 'romance', 'chain'],
        trackTypes: ['all'],
        rarity: 'uncommon', cooldown: 3,
        chainId: 'cp_romance_chain',
        label: '💞暧昧',
        condition: function(ctx){
            return ctx.npcs.length >= 2;
        },
        weight: function(ctx){ return 20; },
        execute: function(ctx, npcs){
            var a = npcs[0], b = npcs[1] || npcs[0];
            return { text: '💞' + a.emoji + a.name + '和' + b.emoji + b.name + '的目光在镜子里交汇了一秒，又各自移开。', npcId: a.id, changes: {friend:2, love:1}, pChanges: {}, riskMod:0, heatMod:3, style:'warm' };
        }
    },
    {
        id: 'cp_chain_2_secret',
        title: '偷偷关心',
        tags: ['cp', 'romance', 'chain'],
        trackTypes: ['all'],
        rarity: 'uncommon', cooldown: 2,
        chainId: 'cp_romance_chain',
        label: '💞暧昧',
        condition: function(ctx){
            return ctx.npcs.some(function(n){ return (n.love || 0) >= 1; });
        },
        weight: function(ctx){ return ctx.npcs.some(function(n){ return n.love >= 1; }) ? 35 : 5; },
        execute: function(ctx, npcs){
            var lovers = npcs.filter(function(n){ return (n.love || 0) >= 1; });
            var a = lovers[0] || npcs[0], b = npcs.find(function(n){ return n.id !== a.id && n.name === a.cpWith; }) || npcs[1] || npcs[0];
            return { text: '💞' + a.emoji + a.name + '悄悄在' + b.emoji + b.name + '的包里放了一瓶水。没有人看到。', npcId: a.id, changes: {friend:3, love:3}, pChanges: {}, riskMod:0, heatMod:5, style:'warm' };
        }
    },
    {
        id: 'cp_chain_3_confession',
        title: '天台告白',
        tags: ['cp', 'romance', 'chain', 'legendary'],
        trackTypes: ['all'],
        rarity: 'legendary', cooldown: 8,
        chainId: 'cp_romance_chain',
        label: '💞暧昧',
        condition: function(ctx){
            return ctx.npcs.some(function(n){ return (n.love || 0) >= 20 && n.cpWith; });
        },
        weight: function(ctx){
            var deepLovers = ctx.npcs.filter(function(n){ return (n.love || 0) >= 20; });
            return deepLovers.length >= 2 ? 50 : 10;
        },
        execute: function(ctx, npcs){
            var a = npcs.find(function(n){ return (n.love || 0) >= 20 && n.cpWith; });
            if(!a) return null;
            var b = npcs.find(function(n){ return n.name === a.cpWith; }) || npcs[1] || npcs[0];
            return { text: '💞深夜天台。' + a.emoji + a.name + '终于对' + b.emoji + b.name + '说出了那句话。风很大，但他们都听得很清楚。', npcId: a.id, changes: {friend:10, love:15, status:'上升期'}, pChanges: {}, riskMod:3, heatMod:20, style:'special', label:'💞暧昧' };
        }
    }
]);
