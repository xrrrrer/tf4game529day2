// === js/collapse-panel.js — 可复用折叠面板控制器 v3 ===
// v3：事件委托模式 — 不再给每个 header 单独绑定事件
// 用法：
//   <div data-collapse-panel="标题" data-collapse-color="pink" data-collapse-id="rank">
//   data-collapse-pc="collapsed"  → PC 端也折叠
//   data-collapse-open="true"     → 默认展开

(function(){
    'use strict';

    var STORAGE_KEY = 'tf4_collapse_states';

    function _loadStates() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
        } catch(e) { return {}; }
    }

    function _saveState(id, isOpen) {
        try {
            var states = _loadStates();
            states[id] = isOpen;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(states));
        } catch(e) { /* storage full, ignore */ }
    }

    function _setOpenHeight(body) {
        // 先清除 max-height 让浏览器计算真实高度
        body.style.maxHeight = 'none';
        // 双重 rAF 确保浏览器完成 reflow 后再读取 scrollHeight
        requestAnimationFrame(function() {
            requestAnimationFrame(function() {
                var h = body.scrollHeight;
                if (h > 0) {
                    body.style.maxHeight = h + 'px';
                }
            });
        });
    }

    function _togglePanel(panel, body, stateId) {
        var isOpen = panel.classList.contains('open');
        if (isOpen) {
            panel.classList.remove('open');
            body.style.maxHeight = '0';
            if (stateId) _saveState(stateId, false);
        } else {
            panel.classList.add('open');
            _setOpenHeight(body);
            if (stateId) _saveState(stateId, true);
        }
    }

    function _initOne(panel) {
        if (panel._collapseInited) return;
        panel._collapseInited = true;

        var title = panel.getAttribute('data-collapse-panel') || '';
        var color = panel.getAttribute('data-collapse-color') || '';
        var badge = panel.getAttribute('data-collapse-badge') || '';
        var pcMode = panel.getAttribute('data-collapse-pc') || '';
        var stateId = panel.getAttribute('data-collapse-id') || '';
        var savedStates = _loadStates();
        var defaultOpen = panel.getAttribute('data-collapse-open') === 'true';

        // 状态记忆优先
        if (stateId && stateId in savedStates) {
            defaultOpen = savedStates[stateId];
        }

        // 是否已是 .panel 结构
        var isPanel = panel.classList.contains('panel');
        var header, body;

        if (isPanel) {
            header = panel.querySelector(':scope > .panel__header');
            body   = panel.querySelector(':scope > .panel__body');
            if (!header || !body) { isPanel = false; }
        }

        if (!isPanel) {
            // ---- 标准模式 ----

            // 提取 header 内常驻元素（data-collapse-header-content）
            // 这些元素不会进入 collapse-body，始终显示在 header 行
            var headerExtras = panel.querySelectorAll('[data-collapse-header-content]');
            var headerExtrasHTML = '';
            headerExtras.forEach(function(el) {
                headerExtrasHTML += el.outerHTML;
                el.remove();
            });

            // 创建 header
            header = document.createElement('div');
            header.className = 'collapse-header';
            header.setAttribute('tabindex', '0');
            header.setAttribute('role', 'button');
            header.setAttribute('data-action', 'toggleCollapse');
            header.setAttribute('aria-expanded', String(defaultOpen));
            header.innerHTML = '<span class="collapse-header-title">' + title +
                (badge ? '<span class="collapse-badge">' + badge + '</span>' : '') +
                '</span>' +
                '<span class="collapse-header-extras">' + headerExtrasHTML + '</span>' +
                '<span class="collapse-arrow">▼</span>';

            // 创建 body
            body = document.createElement('div');
            body.className = 'collapse-body';
            while (panel.firstChild) { body.appendChild(panel.firstChild); }
            panel.appendChild(header);
            panel.appendChild(body);
            panel.classList.add('collapse-panel');
        } else {
            // ---- .panel 模式 ----
            header.setAttribute('tabindex', '0');
            header.setAttribute('role', 'button');
            header.setAttribute('data-action', 'toggleCollapse');
            header.setAttribute('aria-expanded', String(defaultOpen));
            if (!header.querySelector('.collapse-arrow')) {
                var arrow = document.createElement('span');
                arrow.className = 'collapse-arrow';
                arrow.textContent = '▼';
                header.appendChild(arrow);
            }
            if (badge && !header.querySelector('.collapse-badge')) {
                var badgeEl = document.createElement('span');
                badgeEl.className = 'collapse-badge';
                badgeEl.textContent = badge;
                var firstSpan = header.querySelector('span');
                if (firstSpan) firstSpan.appendChild(badgeEl);
            }
        }

        if (color) panel.classList.add(color);
        if (pcMode === 'collapsed') panel.classList.add('pc-collapsed');
        if (defaultOpen) panel.classList.add('open');

        // 初始高度
        if (defaultOpen || (window.innerWidth >= 1024 && pcMode !== 'collapsed')) {
            _setOpenHeight(body);
        }
    }

    // ============================================================
    // 公开 API（供 global-delegate.js 调用）
    // ============================================================

    function initCollapsePanels() {
        var panels = document.querySelectorAll('[data-collapse-panel]');
        panels.forEach(_initOne);
    }

    window.toggleCollapsePanel = function(panel) {
        var body = panel.querySelector(':scope > .collapse-body') || panel.querySelector(':scope > .panel__body');
        var stateId = panel.getAttribute('data-collapse-id') || '';
        if (body) _togglePanel(panel, body, stateId);
    };

    window.refreshCollapsePanels = initCollapsePanels;

    // 窗口 resize 刷新展开高度
    var _resizeTimer = null;
    window.addEventListener('resize', function() {
        clearTimeout(_resizeTimer);
        _resizeTimer = setTimeout(function() {
            document.querySelectorAll('.collapse-panel.open > .collapse-body, .panel.open[data-collapse-panel] > .panel__body').forEach(function(body) {
                body.style.maxHeight = 'none';
                body.style.maxHeight = body.scrollHeight + 'px';
            });
        }, 200);
    });

    // DOM 就绪
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initCollapsePanels);
    } else {
        initCollapsePanels();
    }

    // MutationObserver 自动检测新 panel
    if (typeof MutationObserver !== 'undefined') {
        var observer = new MutationObserver(function(mutations) {
            var found = false;
            mutations.forEach(function(m) {
                m.addedNodes.forEach(function(node) {
                    if (node.nodeType === 1 && node.querySelectorAll) {
                        if (node.hasAttribute && node.hasAttribute('data-collapse-panel')) found = true;
                        if (node.querySelectorAll('[data-collapse-panel]').length > 0) found = true;
                    }
                });
            });
            if (found) initCollapsePanels();
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }
})();
