// === js/ui/renderTopBar.js — 顶栏渲染器 ===
// 依赖：gameState, TIMELINE_PHASES, escapeHtml

(function(){
    'use strict';

    function render() {
        if (typeof gameState === 'undefined') return;
        var riskEl = document.getElementById('global-risk');
        var heatEl = document.getElementById('global-heat');
        var dateEl = document.getElementById('current-date');
        if (riskEl) riskEl.textContent = '\u26a0\ufe0f' + gameState.globalRisk;
        if (heatEl) heatEl.textContent = '\ud83d\udd25' + gameState.globalHeat;
        if (dateEl && typeof TIMELINE_PHASES !== 'undefined') {
            var phase = TIMELINE_PHASES[gameState.currentPhaseIndex];
            dateEl.textContent = gameState.date.toLocaleDateString('zh-CN') + '|' + phase.emoji + phase.name;
        }
    }

    // 保留旧全局函数兼容
    window.renderTopBar = render;

    if (typeof UIDispatcher !== 'undefined') {
        UIDispatcher.register('topBar', render);
    }
})();
