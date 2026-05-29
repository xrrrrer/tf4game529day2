// === js/ui/dispatcher.js — UI 渲染调度器 v2 ===
// v2 新增：子键增量更新 + 渲染统计 + 移动端合批优化
// 核心职责：注册渲染器 → 标记脏 → rAF合批 → 增量渲染
// 后期 Vue3 迁移时，替换为 Pinia watch → 组件重渲染

var UIDispatcher = (function(){
    'use strict';

    // ---- 内部状态 ----
    var _renderers = {};         // id → { render, needsUpdate, supportsSubKey, _fullRenderCount }
    var _dirty = new Set();      // 脏渲染器 ID 集合
    var _dirtySubKeys = {};      // id → Set of subKeys（增量更新用）
    var _rafId = null;
    var _flushScheduled = false;  // 是否已有待执行的 flush
    var _stats = { flushes: 0, fullRenders: 0, partialRenders: 0, skippedRenders: 0 };

    // ---- 移动端检测 ----
    var _isMobile = false;
    function _checkMobile() {
        _isMobile = window.innerWidth < 1024;
    }
    _checkMobile();
    window.addEventListener('resize', _checkMobile, { passive: true });

    // ============================================================
    // PUBLIC API
    // ============================================================

    /**
     * 注册渲染器
     * @param {string} id - 唯一标识符
     * @param {function} renderFn - 渲染函数，签名 (subKeys?: Array)
     * @param {object} [opts] - 选项
     * @param {boolean} [opts.supportsSubKey] - 是否支持子键增量更新
     */
    function register(id, renderFn, opts) {
        opts = opts || {};
        _renderers[id] = {
            render: renderFn,
            needsUpdate: false,
            supportsSubKey: !!opts.supportsSubKey,
            _fullRenderCount: 0
        };
        _dirtySubKeys[id] = new Set();
    }

    /**
     * 标记脏（触发重渲染）
     * @param {string} id - 渲染器 ID
     * @param {number|string|Array} [subKey] - 可选子键（如 NPC ID），支持增量更新
     *   例：markDirty('npcGrid', 3) → 只重建 NPC#3 卡片
     *   例：markDirty('npcGrid', [1,3,5]) → 批量增量
     *   例：markDirty('topBar') → 全量重建顶栏
     */
    function markDirty(id, subKey) {
        var r = _renderers[id];
        if (!r) return;

        r.needsUpdate = true;
        _dirty.add(id);

        // 子键增量标记
        if (subKey !== undefined && subKey !== null && r.supportsSubKey) {
            if (Array.isArray(subKey)) {
                subKey.forEach(function(k) { _dirtySubKeys[id].add(k); });
            } else {
                _dirtySubKeys[id].add(subKey);
            }
        } else {
            // 无子键 → 全量刷新
            _dirtySubKeys[id].clear();
            _dirtySubKeys[id].add('__FULL__');
        }

        _scheduleFlush();
    }

    /**
     * 标记全部脏（兼容旧代码，新代码优先使用精准 markDirty）
     */
    function markAllDirty() {
        Object.keys(_renderers).forEach(function(id) {
            var r = _renderers[id];
            r.needsUpdate = true;
            _dirty.add(id);
            _dirtySubKeys[id].clear();
            _dirtySubKeys[id].add('__FULL__');
        });
        _scheduleFlush();
    }

    /**
     * 立即刷新指定渲染器（跳过合批）
     */
    function flushNow(id) {
        var r = _renderers[id];
        if (!r) return;
        try {
            r.render();
            r._fullRenderCount++;
        } catch(e) { console.error('[UIDispatcher] render error:', id, e); }
        r.needsUpdate = false;
        _dirty.delete(id);
        _dirtySubKeys[id].clear();
    }

    /**
     * 立即刷新所有脏渲染器（跳过 rAF 等待）
     * 核心优化：支持子键增量渲染，只更新变化的卡片
     */
    function flushAll() {
        _cancelScheduledFlush();

        if (_dirty.size === 0) {
            _stats.skippedRenders++;
            return;
        }

        _stats.flushes++;
        var dirtyIds = Array.from(_dirty);

        dirtyIds.forEach(function(id) {
            var r = _renderers[id];
            if (!r || !r.needsUpdate) {
                _dirty.delete(id);
                _dirtySubKeys[id].clear();
                return;
            }

            var subKeySet = _dirtySubKeys[id];
            var isFull = !r.supportsSubKey || subKeySet.has('__FULL__') || subKeySet.size === 0;

            try {
                if (isFull) {
                    r.render();
                    _stats.fullRenders++;
                } else {
                    r.render(Array.from(subKeySet));
                    _stats.partialRenders++;
                }
                r._fullRenderCount++;
            } catch(e) {
                console.error('[UIDispatcher] render error:', id, e);
            }

            // 清除脏标记
            r.needsUpdate = false;
            _dirty.delete(id);
            subKeySet.clear();
        });
    }

    // ============================================================
    // 内部方法
    // ============================================================

    function _scheduleFlush() {
        if (_flushScheduled) return;
        _flushScheduled = true;

        // 移动端用更长的合批窗口（减少重绘次数，避免掉帧）
        var delay = _isMobile ? 32 : 0; // 移动端 ~2帧合批, PC端下一帧

        if (delay > 0) {
            _rafId = setTimeout(function() {
                _rafId = null;
                _flushScheduled = false;
                flushAll();
            }, delay);
        } else {
            _rafId = requestAnimationFrame(function() {
                _rafId = null;
                _flushScheduled = false;
                flushAll();
            });
        }
    }

    function _cancelScheduledFlush() {
        _flushScheduled = false;
        if (_rafId !== null) {
            if (typeof _rafId === 'number') {
                clearTimeout(_rafId);
            } else {
                cancelAnimationFrame(_rafId);
            }
            _rafId = null;
        }
    }

    /** 销毁（Vue3 迁移时调用） */
    function destroy() {
        _cancelScheduledFlush();
        _renderers = {};
        _dirty.clear();
        _dirtySubKeys = {};
        _stats = { flushes: 0, fullRenders: 0, partialRenders: 0, skippedRenders: 0 };
    }

    /** 调试：列出所有注册的渲染器及其状态 */
    function listRenderers() {
        return Object.keys(_renderers).map(function(id) {
            var r = _renderers[id];
            return {
                id: id,
                dirty: _dirty.has(id),
                subKeys: r.supportsSubKey ? Array.from(_dirtySubKeys[id] || []) : null,
                fullRenders: r._fullRenderCount,
                supportsSubKey: r.supportsSubKey
            };
        });
    }

    /** 调试：获取渲染统计 */
    function getStats() {
        return {
            flushes: _stats.flushes,
            fullRenders: _stats.fullRenders,
            partialRenders: _stats.partialRenders,
            skippedRenders: _stats.skippedRenders,
            rendererCount: Object.keys(_renderers).length,
            isMobile: _isMobile
        };
    }

    /** 重置统计 */
    function resetStats() {
        _stats = { flushes: 0, fullRenders: 0, partialRenders: 0, skippedRenders: 0 };
        Object.keys(_renderers).forEach(function(id) {
            _renderers[id]._fullRenderCount = 0;
        });
    }

    return {
        register: register,
        markDirty: markDirty,
        markAllDirty: markAllDirty,
        flushNow: flushNow,
        flushAll: flushAll,
        destroy: destroy,
        listRenderers: listRenderers,
        getStats: getStats,
        resetStats: resetStats
    };
})();

// === 全局快捷函数 ===
function scheduleUIUpdate(id, subKey) {
    if (!id) { UIDispatcher.markAllDirty(); return; }
    UIDispatcher.markDirty(id, subKey);
}
function flushUI() { UIDispatcher.flushAll(); }
