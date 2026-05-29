// === js/events/registry.js — 事件注册中心 ===
// 所有事件在此注册，支持动态权重、条件触发、冷却、事件链

var EventRegistry = (function(){
    'use strict';

    var _events = {};           // id → eventDef
    var _byTag = {};            // tag → [eventIds]
    var _byTrack = {};          // trackType → [eventIds]
    var _byRarity = {};         // rarity → [eventIds]
    var _byChain = {};          // chainId → [eventIds] (有序)
    var _cooldowns = {};        // eventId → 剩余冷却轮数

    /** 注册一个事件 */
    function register(eventDef){
        if(!eventDef.id){
            console.warn('[EventRegistry] 事件缺少 id，跳过');
            return;
        }
        var id = eventDef.id;
        if(_events[id]){
            console.warn('[EventRegistry] 重复事件 ID:', id);
        }
        _events[id] = eventDef;

        // 索引：tags
        var tags = eventDef.tags || [];
        tags.forEach(function(t){
            if(!_byTag[t]) _byTag[t] = [];
            _byTag[t].push(id);
        });

        // 索引：trackTypes
        var tracks = eventDef.trackTypes || [];
        tracks.forEach(function(tt){
            if(!_byTrack[tt]) _byTrack[tt] = [];
            _byTrack[tt].push(id);
        });

        // 索引：rarity
        var rarity = eventDef.rarity || 'common';
        if(!_byRarity[rarity]) _byRarity[rarity] = [];
        _byRarity[rarity].push(id);

        // 索引：事件链
        if(eventDef.chainId){
            if(!_byChain[eventDef.chainId]) _byChain[eventDef.chainId] = [];
            _byChain[eventDef.chainId].push(id);
        }
    }

    /** 批量注册 */
    function registerAll(eventDefs){
        eventDefs.forEach(register);
    }

    /** 获取单个事件定义 */
    function get(id){
        return _events[id] || null;
    }

    /** 按 trackType 获取候选事件 */
    function getByTrack(trackType){
        return (_byTrack[trackType] || []).map(function(id){ return _events[id]; }).filter(Boolean);
    }

    /** 按 tag 获取 */
    function getByTag(tag){
        return (_byTag[tag] || []).map(function(id){ return _events[id]; }).filter(Boolean);
    }

    /** 按 rarity 获取 */
    function getByRarity(rarity){
        return (_byRarity[rarity] || []).map(function(id){ return _events[id]; }).filter(Boolean);
    }

    /** 获取事件链中的下一个事件 */
    function getNextInChain(chainId, currentIdx){
        var chain = _byChain[chainId];
        if(!chain) return null;
        var nextIdx = (currentIdx || -1) + 1;
        if(nextIdx >= chain.length) return null;
        return _events[chain[nextIdx]] || null;
    }

    /** 获取所有注册事件 */
    function getAll(){
        return Object.values(_events);
    }

    /** 获取事件总数 */
    function count(){
        return Object.keys(_events).length;
    }

    // ---- 冷却系统 ----

    /** 设置冷却 */
    function setCooldown(eventId, rounds){
        rounds = rounds || 0;
        if(rounds > 0){
            _cooldowns[eventId] = rounds;
        }
    }

    /** 检查是否冷却中 */
    function isOnCooldown(eventId){
        return (_cooldowns[eventId] || 0) > 0;
    }

    /** 获取剩余冷却 */
    function getCooldown(eventId){
        return _cooldowns[eventId] || 0;
    }

    /** 每轮推进冷却 */
    function tickCooldowns(){
        Object.keys(_cooldowns).forEach(function(id){
            if(_cooldowns[id] > 0){
                _cooldowns[id]--;
                if(_cooldowns[id] <= 0) delete _cooldowns[id];
            }
        });
    }

    /** 重置所有冷却 */
    function resetCooldowns(){
        _cooldowns = {};
    }

    return {
        register: register,
        registerAll: registerAll,
        get: get,
        getByTrack: getByTrack,
        getByTag: getByTag,
        getByRarity: getByRarity,
        getNextInChain: getNextInChain,
        getAll: getAll,
        count: count,
        setCooldown: setCooldown,
        isOnCooldown: isOnCooldown,
        getCooldown: getCooldown,
        tickCooldowns: tickCooldowns,
        resetCooldowns: resetCooldowns,
        // 内部暴露
        _events: _events,
        _byTag: _byTag
    };
})();
