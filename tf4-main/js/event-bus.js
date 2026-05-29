// === js/event-bus.js — 轻量发布订阅 ===
// Phase 2 基础设施，当前为后续解耦做准备，不修改任何现有代码

const EventBus = (function(){
    'use strict';
    const _listeners = {};

    function on(event, fn, once=false){
        if(typeof fn !== 'function') return;
        if(!_listeners[event]) _listeners[event] = [];
        _listeners[event].push({fn, once});
    }

    function off(event, fn){
        if(!_listeners[event]) return;
        if(fn){
            _listeners[event] = _listeners[event].filter(l => l.fn !== fn);
        } else {
            delete _listeners[event];
        }
    }

    function once(event, fn){
        on(event, fn, true);
    }

    function emit(event, ...args){
        if(!_listeners[event]) return;
        const toRemove = [];
        _listeners[event].forEach(l => {
            try { l.fn(...args); } catch(e) { console.warn('[EventBus]', event, e); }
            if(l.once) toRemove.push(l);
        });
        _listeners[event] = _listeners[event].filter(l => !toRemove.includes(l));
        if(_listeners[event].length === 0) delete _listeners[event];
    }

    function clear(){
        for(const k in _listeners) delete _listeners[k];
    }

    function listEvents(){
        return Object.keys(_listeners).map(k => ({event: k, count: _listeners[k].length}));
    }

    return { on, off, once, emit, clear, listEvents };
})();
