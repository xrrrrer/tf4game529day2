// === js/ui/renderTimeline.js — 时间线 + 确认按钮渲染器 ===

(function(){
    'use strict';

    function renderTimeline() {
        if (typeof gameState === 'undefined' || typeof TIMELINE_PHASES === 'undefined') return;
        var phase = TIMELINE_PHASES[gameState.currentPhaseIndex];
        var nameEl = document.getElementById('phase-name');
        var dateEl = document.getElementById('phase-date-range');
        var descEl = document.getElementById('phase-desc');
        var fillEl = document.getElementById('timeline-fill');
        if (nameEl) nameEl.textContent = phase.name;
        if (dateEl) dateEl.textContent = phase.startDate;
        if (descEl) descEl.textContent = phase.desc;
        if (fillEl && typeof getPhaseProgress === 'function') {
            fillEl.style.width = getPhaseProgress() + '%';
        }
        // 阶段标记
        for (var i = 1; i <= 8; i++) {
            var marker = document.getElementById('marker-' + i);
            if (!marker) continue;
            marker.classList.remove('active', 'passed');
            if (i === gameState.currentPhaseIndex + 1) marker.classList.add('active');
            else if (i < gameState.currentPhaseIndex + 1) marker.classList.add('passed');
        }
    }

    function updateConfirmButton() {
        var btn = document.getElementById('confirm-execute-btn');
        if (btn) btn.textContent = '\u2705 \u786e\u8ba4\u6267\u884c\u6240\u9009\u884c\u52a8\uff08\u5df2\u9009' + gameState.selectedOptions.length + '\u9879\uff09';
    }

    // 保留旧全局函数
    window.renderTimeline = renderTimeline;
    window.updateConfirmButton = updateConfirmButton;

    if (typeof UIDispatcher !== 'undefined') {
        UIDispatcher.register('timeline', renderTimeline);
        UIDispatcher.register('confirmBtn', updateConfirmButton);
    }
})();
