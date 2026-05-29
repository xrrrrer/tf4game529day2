// === js/events/crisis/index.js — 危机事件（塌房/黑化/内耗爆发） ===
EventRegistry.registerAll([
    // ---- 黑化/内耗爆发 ----
    {
        id: 'crisis_meltdown',
        title: '情绪崩溃',
        tags: ['crisis', 'meltdown', 'intense'],
        trackTypes: ['all'],
        rarity: 'rare', cooldown: 5, label: '💔危机',
        condition: function(ctx){
            // 必须有 NPC 处于内耗或紧绷状态
            return ctx.npcs.some(function(n){ return n.status === '内耗' || n.status === '紧绷'; });
        },
        weight: function(ctx){
            var crisisCount = ctx.npcs.filter(function(n){ return n.status === '内耗'; }).length;
            return 15 + crisisCount * 10;
        },
        execute: function(ctx, npcs){
            var crisisNpc = npcs.find(function(n){ return n.status === '内耗' || n.status === '紧绷'; }) || npcs[0];
            return { text: '💔' + crisisNpc.emoji + crisisNpc.name + '情绪达到临界点，在排练中突然崩溃...', npcId: crisisNpc.id, changes: {status:'内耗', friend:-5, vinegar:10}, pChanges: {}, riskMod:8, heatMod:15, style:'risky', label:'💔危机' };
        }
    },

    // ---- 塌房事件（高风险触发） ----
    {
        id: 'crisis_scandal_rumor',
        title: '丑闻爆料',
        tags: ['crisis', 'scandal', 'risky'],
        trackTypes: ['all'],
        rarity: 'legendary', cooldown: 10, label: '🚨塌房',
        condition: function(ctx){
            return ctx.globalRisk >= 45;
        },
        weight: function(ctx){
            return ctx.globalRisk >= 60 ? 25 : (ctx.globalRisk >= 45 ? 12 : 0);
        },
        execute: function(ctx, npcs){
            var victim = npcs[Math.floor(Math.random() * Math.min(3, npcs.length))];
            return { text: '🚨匿名账号在论坛放出疑似' + victim.emoji + victim.name + '的私下照片，引发粉丝集体恐慌...', npcId: victim.id, changes: {status:'紧绷', popularity:-8, vinegar:5}, pChanges: {'饭圈内讧值':15}, riskMod:15, heatMod:25, style:'risky', label:'🚨塌房' };
        }
    },

    // ---- 粉圈内战 ----
    {
        id: 'crisis_fandom_war',
        title: '粉圈撕逼',
        tags: ['crisis', 'fandom', 'risky'],
        trackTypes: ['前线站姐', '深度观察者', 'all'],
        rarity: 'uncommon', cooldown: 3, label: '⚔️粉圈',
        condition: function(ctx){
            return ctx.globalHeat >= 35;
        },
        weight: function(ctx){
            return ctx.globalHeat >= 60 ? 40 : (ctx.globalHeat >= 35 ? 20 : 0);
        },
        execute: function(ctx, npcs){
            var a = npcs[0], b = npcs[1] || npcs[0];
            return { text: '⚔️' + a.emoji + a.name + '和' + b.emoji + b.name + '的粉丝在超话爆发大规模互撕，场面失控...', npcId: a.id, changes: {vinegar:8}, pChanges: {'饭圈内讧值':20}, riskMod:10, heatMod:12, style:'risky', label:'⚔️粉圈' };
        }
    },

    // ---- CP 爆发事件 ----
    {
        id: 'crisis_cp_explosion',
        title: 'CP发糖/BE',
        tags: ['crisis', 'cp', 'special'],
        trackTypes: ['all'],
        rarity: 'rare', cooldown: 4, label: '💞CP',
        condition: function(ctx){
            return ctx.npcs.some(function(n){ return n.cpWith && n.cpLove >= 20; });
        },
        weight: function(ctx){
            var cpCount = ctx.npcs.filter(function(n){ return n.cpWith && n.cpLove >= 20; }).length;
            return 10 + cpCount * 8;
        },
        execute: function(ctx, npcs){
            var cpNpc = npcs.find(function(n){ return n.cpWith && n.cpLove >= 20; }) || npcs[0];
            var isSweet = Math.random() < 0.6;
            if(isSweet){
                return { text: '💞' + cpNpc.emoji + cpNpc.name + '与' + cpNpc.cpWith + '在镜头前不经意的互动引发CP粉疯狂截屏！', npcId: cpNpc.id, changes: {friend:3, love:2}, pChanges: {}, riskMod:0, heatMod:10, style:'warm', label:'💞CP' };
            } else {
                return { text: '💔' + cpNpc.emoji + cpNpc.name + '与' + cpNpc.cpWith + '在排练中发生争执，CP粉心碎一地...', npcId: cpNpc.id, changes: {friend:-4, vinegar:6}, pChanges: {}, riskMod:3, heatMod:20, style:'risky', label:'💞CP' };
            }
        }
    }
]);
