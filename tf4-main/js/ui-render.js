// === js/ui-render.js — UI 调度兼容层 v3 ===
// v3：接入 UpdatePipeline 分阶段调度
// 所有 renderXxx() 已迁移到 js/ui/render*.js，并注册到 UIDispatcher
// 此文件仅保留：updateUI / updateUINow / toggleDataPanel

var _uiUpdatePending = false;

/**
 * 调度 UI 更新（异步，合批到下一帧）
 * 接入 UpdatePipeline，不再一次性全量冲刷
 */
function updateUI() {
    if (_uiUpdatePending) return;
    _uiUpdatePending = true;
    requestAnimationFrame(function() {
        _uiUpdatePending = false;
        if (typeof UpdatePipeline !== 'undefined') {
            // Pipeline 模式下：scheduleFlush 会被合并+分阶段
            UpdatePipeline.scheduleFlush('normal');
        } else if (typeof UIDispatcher !== 'undefined') {
            // 回退：直接冲刷
            UIDispatcher.flushAll();
        }
    });
}

/**
 * 立即更新 UI — critical 阶段（AI 返回后立即可见的内容）
 */
function updateUINow() {
    _uiUpdatePending = false;
    if (typeof UpdatePipeline !== 'undefined') {
        UpdatePipeline.scheduleFlush('high');
    } else if (typeof UIDispatcher !== 'undefined') {
        UIDispatcher.flushAll();
    }
}

/**
 * 切换数据面板显示 — 全量刷新
 */
function toggleDataPanel() {
    var p = document.getElementById('data-panel');
    if (!p) return;
    p.classList.toggle('hidden');
    if (!p.classList.contains('hidden')) {
        if (typeof UIDispatcher !== 'undefined') {
            UIDispatcher.markAllDirty();
            UIDispatcher.flushAll();
        }
    }
}

// ============================================================
// 向后兼容：旧代码中直接调用 renderXxx() 的全局函数
// 这些是从 ui-render.js 原始版本保留的签名，
// 现在委托给 UIDispatcher 中注册的渲染器
// ============================================================

var _legacyRenderWarned = {};

function _legacyRender(id, fn) {
    // 如果 UIDispatcher 可用，直接调用注册的渲染器
    if (typeof UIDispatcher !== 'undefined') {
        UIDispatcher.flushNow(id);
        return;
    }
    // 回退：检查 window 上是否有对应函数
    if (typeof fn === 'function') {
        if (!_legacyRenderWarned[id]) {
            console.warn('[ui-render] 直接调用 ' + id + '()，建议改用 UIDispatcher.markDirty("' + id + '")');
            _legacyRenderWarned[id] = true;
        }
        fn();
    }
}

// 保留旧全局函数签名（兼容旧代码中的直接调用）
// 注意：实际的渲染逻辑在 js/ui/render*.js 中，已注册到 UIDispatcher
function renderTopBar()       { _legacyRender('topBar'); }
function renderMasterStatus() { _legacyRender('masterStatus'); }
function renderCPBox()        { _legacyRender('cpBox'); }
function renderNPCGrid()      { _legacyRender('npcGrid'); }

