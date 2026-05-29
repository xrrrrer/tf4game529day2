// === js/ui/renderCP.js — CP 关系 + 快速状态 + 按钮栏渲染器 ===

(function(){
    'use strict';

    function renderCPBox() {
        if (typeof gameState === 'undefined') return;
        var cpBox = document.getElementById('cp-display-box');
        if (!cpBox) return;
        cpBox.replaceChildren();
        var cpHTML = '';
        var dp = new Set();
        gameState.npcs.forEach(function(n) {
            if (n.cpWith && n.cpLove >= 15 && !dp.has(n.name + '-' + n.cpWith)) {
                dp.add(n.name + '-' + n.cpWith);
                cpHTML += '<div class="cp-card">\ud83e\uddec' + escapeHtml(n.name) + '\u00d7' + escapeHtml(n.cpWith) + ' ' + escapeHtml(n.cpLove) + '</div>';
            }
        });
        if (typeof safeSetHTML === 'function') { safeSetHTML(cpBox, cpHTML); } else { cpBox.innerHTML = cpHTML; }
    }

    function updateQuickStats() {
        if (typeof gameState === 'undefined') return;
        var qs = document.getElementById('quick-stats');
        if (qs) qs.textContent = '\ud83d\udcc5' + gameState.date.toLocaleDateString('zh-CN') + '|\u26a0\ufe0f' + gameState.globalRisk + '|\ud83d\udd25' + gameState.globalHeat + '|\ud83d\udd04' + gameState.roundCount + '\u8f6e';
    }

    function updateTopBarButtons() {
        var container = document.getElementById('top-bar-btns');
        if (!container) return;
        var html = '<button class="btn-sm btn-lavender" data-action="topBar:feedback">\ud83d\udcec\u53cd\u9988</button>';
        html += '<button class="btn-sm btn-rose" data-action="topBar:personal">\ud83d\udc64\u6211\u7684</button>';
        html += '<button class="btn-sm btn-mint" data-action="topBar:gossip">\ud83d\udcd3\u516b\u5366</button>';
        html += '<button class="btn-sm btn-blue" data-action="topBar:ranking">\ud83d\udcca\u6392\u884c</button>';
        html += '<button class="btn-sm btn-lavender" data-action="topBar:target">\ud83c\udfaf\u4e3b\u653b</button>';
        if (gameState.identityType === '\u524d\u7ebf\u7ad9\u59d0') {
            html += '<button class="btn-sm btn-lavender" data-action="topBar:switch">\ud83d\udcf8\u6362\u62c5</button>';
        }
        html += '<button class="btn-sm btn-rose" data-action="topBar:chat">\ud83d\udcac\u79c1\u804a</button>';
        html += '<button class="btn-sm btn-lavender" data-action="topBar:memories">\ud83d\udcd6\u56de\u5fc6</button>';
        html += '<button class="btn-sm btn-mint" data-action="topBar:save">\ud83d\udcbe\u5b58\u6863</button>';
        html += '<button class="btn-sm btn-blue" data-action="topBar:load">\ud83d\udcc2\u8bfb\u6863</button>';
        html += '<button class="btn-sm btn-coral" data-action="topBar:reset">\ud83d\udd04\u91cd\u7f6e</button>';
        if (typeof safeSetHTML === 'function') { safeSetHTML(container, html); } else { container.innerHTML = html; }
        // 不再需要 bindTopBarButtons() — global-delegate.js 通过 data-action 委托处理
    }

    // 保留旧全局函数
    window.renderCPBox = renderCPBox;
    window.updateQuickStats = updateQuickStats;
    window.updateTopBarButtons = updateTopBarButtons;

    if (typeof UIDispatcher !== 'undefined') {
        UIDispatcher.register('cpBox', renderCPBox);
        UIDispatcher.register('quickStats', updateQuickStats);
        UIDispatcher.register('topBarBtns', updateTopBarButtons);
    }
})();
