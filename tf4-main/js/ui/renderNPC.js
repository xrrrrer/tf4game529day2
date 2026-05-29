// === js/ui/renderNPC.js — NPC 网格 + 主控状态渲染器 v3 ===
// v3：移动端分页轮播（4张/页 × N页）+ PC 全量 grid
// 依赖：gameState, escapeHtml, safeSetHTML

(function(){
    'use strict';

    // ---- 分页配置 ----
    var PAGE_SIZE = 4;          // 每页卡片数（2×2）
    var _currentPage = 0;
    var _totalPages = 1;
    var _touchStartX = 0;
    var _touchStartY = 0;
    var _swipeThreshold = 40;   // 最小滑动距离(px)

    // ---- 移动端检测 ----
    function _isMobile() {
        return window.innerWidth < 1024;
    }

    // ---- NPC 卡片 HTML 生成（纯函数）----
    function _buildCardHTML(n) {
        return '<strong>' + escapeHtml(n.emoji) + escapeHtml(n.name) + '</strong>(' + escapeHtml(n.age) + ')' +
            '<span class="chat-icon" data-action="openChatFromCard" data-npc-id="' + n.id + '">\ud83d\udcac</span><br>' +
            '\ud83d\udcc8' + escapeHtml(n.popularity) + ' \u70ed\u5ea6 | \ud83e\udd1d\u597d\u611f:' + escapeHtml(n.friend) + ' | \ud83d\udc97\u604b\u7231:' + escapeHtml(n.love||0) + '<br>' +
            '\ud83d\udd12\u4fe1\u4efb:' + escapeHtml(n.relationship?.trust||0) + ' | \ud83d\ude30\u538b\u529b:' + escapeHtml(n.mental?.stress||0) + ' | \ud83c\udf1f\u821e\u53f0:' + escapeHtml(n.career?.stagePresence||0) + '<br>' +
            '\ud83c\udfe0' + escapeHtml(n.room||'\u5355\u95f4');
    }

    function _getTierClass(idx) {
        return idx < 5 ? 'top-tier' : idx < 10 ? 'mid-tier' : 'low-tier';
    }

    /** 创建单张卡片 DOM */
    function _createCard(n, idx) {
        var card = document.createElement('div');
        card.className = 'npc-card ' + _getTierClass(idx);
        card.setAttribute('data-npc-id', n.id);
        var html = _buildCardHTML(n);
        if (typeof safeSetHTML === 'function') { safeSetHTML(card, html); } else { card.innerHTML = html; }
        return card;
    }

    /** 原地更新卡片 */
    function _updateCardInPlace(card, n, idx) {
        card.className = 'npc-card ' + _getTierClass(idx);
        card.setAttribute('data-npc-id', n.id);
        var html = _buildCardHTML(n);
        if (typeof safeSetHTML === 'function') { safeSetHTML(card, html); } else { card.innerHTML = html; }
    }

    // ============================================================
    // PC 端：全量 Grid 渲染（保持不变）
    // ============================================================

    function _renderPC(grid, dirtyNpcIds) {
        var isFull = !dirtyNpcIds || dirtyNpcIds.length === 0 || dirtyNpcIds.length > (gameState.npcs.length * 0.6);

        if (isFull) {
            grid.replaceChildren();
            var frag = document.createDocumentFragment();
            gameState.npcs.forEach(function(n, idx) {
                frag.appendChild(_createCard(n, idx));
            });
            grid.appendChild(frag);
            return;
        }

        // 增量更新
        var dirtySet = new Set(dirtyNpcIds);
        var existingCards = grid.querySelectorAll('.npc-card[data-npc-id]');
        var updatedIds = new Set();

        existingCards.forEach(function(card) {
            var npcId = parseInt(card.getAttribute('data-npc-id'), 10);
            if (!dirtySet.has(npcId)) return;
            var npc = gameState.npcs.find(function(n) { return n.id === npcId; });
            if (!npc) { card.remove(); return; }
            _updateCardInPlace(card, npc, gameState.npcs.indexOf(npc));
            updatedIds.add(npcId);
        });

        dirtySet.forEach(function(npcId) {
            if (updatedIds.has(npcId)) return;
            var npc = gameState.npcs.find(function(n) { return n.id === npcId; });
            if (!npc) return;
            var idx = gameState.npcs.indexOf(npc);
            var card = _createCard(npc, idx);
            var allCards = grid.querySelectorAll('.npc-card[data-npc-id]');
            var inserted = false;
            for (var i = 0; i < allCards.length; i++) {
                var cid = parseInt(allCards[i].getAttribute('data-npc-id'), 10);
                if (idx < gameState.npcs.findIndex(function(n) { return n.id === cid; })) {
                    grid.insertBefore(card, allCards[i]);
                    inserted = true;
                    break;
                }
            }
            if (!inserted) grid.appendChild(card);
        });
    }

    // ============================================================
    // 移动端：分页轮播渲染
    // ============================================================

    function _renderMobile(grid, dirtyNpcIds) {
        var npcs = gameState.npcs;
        _totalPages = Math.ceil(npcs.length / PAGE_SIZE);
        if (_currentPage >= _totalPages) _currentPage = _totalPages - 1;
        if (_currentPage < 0) _currentPage = 0;

        // 首次渲染：创建所有页面
        if (!grid._mobilePaged || dirtyNpcIds === null || dirtyNpcIds === undefined ||
            (Array.isArray(dirtyNpcIds) && dirtyNpcIds.length === 0)) {
            _buildAllPages(grid, npcs);
            _goToPage(_currentPage, false); // 无动画
            _renderDots();
            _renderPageLabel();
            return;
        }

        // 增量更新：只更新脏卡片所在的页面
        if (Array.isArray(dirtyNpcIds) && dirtyNpcIds.length > 0) {
            var dirtySet = new Set(dirtyNpcIds);
            var pages = grid.querySelectorAll('.npc-page');
            pages.forEach(function(page) {
                var cards = page.querySelectorAll('.npc-card[data-npc-id]');
                cards.forEach(function(card) {
                    var npcId = parseInt(card.getAttribute('data-npc-id'), 10);
                    if (!dirtySet.has(npcId)) return;
                    var npc = npcs.find(function(n) { return n.id === npcId; });
                    if (npc) _updateCardInPlace(card, npc, npcs.indexOf(npc));
                });
            });
        }
    }

    /** 构建所有分页 */
    function _buildAllPages(grid, npcs) {
        grid.replaceChildren();
        grid._mobilePaged = true;

        for (var p = 0; p < _totalPages; p++) {
            var page = document.createElement('div');
            page.className = 'npc-page';
            page.setAttribute('data-page', p);

            var start = p * PAGE_SIZE;
            var end = Math.min(start + PAGE_SIZE, npcs.length);
            for (var i = start; i < end; i++) {
                page.appendChild(_createCard(npcs[i], i));
            }

            grid.appendChild(page);
        }
    }

    /** 跳转到指定页 */
    function _goToPage(pageIdx, animate) {
        _currentPage = Math.max(0, Math.min(pageIdx, _totalPages - 1));
        var grid = document.getElementById('npc-grid');
        if (!grid) return;

        var offset = -_currentPage * 100;
        if (animate === false) {
            grid.style.transition = 'none';
        } else {
            grid.style.transition = 'transform 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
        }
        grid.style.transform = 'translateX(' + offset + '%)';

        _updateActivePageClass(grid);
        _renderDots();
        _renderPageLabel();

        if (animate === false) {
            // 恢复 transition
            requestAnimationFrame(function() {
                grid.style.transition = 'transform 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
            });
        }
    }

    /** 更新页面 active class */
    function _updateActivePageClass(grid) {
        var pages = grid.querySelectorAll('.npc-page');
        pages.forEach(function(p, i) {
            if (i === _currentPage) {
                p.classList.add('npc-page--active');
            } else {
                p.classList.remove('npc-page--active');
            }
        });
    }

    /** 渲染页面指示圆点 */
    function _renderDots() {
        var dotsContainer = document.getElementById('npc-page-dots');
        var label = document.getElementById('npc-page-label');
        if (!dotsContainer) return;

        if (_totalPages <= 1) {
            dotsContainer.classList.add('hidden');
            if (label) label.classList.add('hidden');
            return;
        }

        dotsContainer.classList.remove('hidden');
        dotsContainer.replaceChildren();

        for (var i = 0; i < _totalPages; i++) {
            var dot = document.createElement('span');
            dot.className = 'npc-page-dot' + (i === _currentPage ? ' active' : '');
            dot.setAttribute('data-page', i);
            dot.setAttribute('role', 'button');
            dot.setAttribute('aria-label', '\u7b2c' + (i + 1) + '\u9875');
            dot.addEventListener('click', (function(p) {
                return function() { _goToPage(p, true); };
            })(i));
            dotsContainer.appendChild(dot);
        }
    }

    /** 渲染页码标签 */
    function _renderPageLabel() {
        var label = document.getElementById('npc-page-label');
        if (!label) return;
        if (_totalPages <= 1) {
            label.classList.add('hidden');
            return;
        }
        label.classList.remove('hidden');
        label.textContent = (_currentPage + 1) + '/' + _totalPages;
    }

    // ---- 触摸滑动 ----

    function _onTouchStart(e) {
        if (!_isMobile()) return;
        _touchStartX = e.touches[0].clientX;
        _touchStartY = e.touches[0].clientY;
    }

    function _onTouchEnd(e) {
        if (!_isMobile() || _totalPages <= 1) return;
        var dx = e.changedTouches[0].clientX - _touchStartX;
        var dy = e.changedTouches[0].clientY - _touchStartY;

        // 水平滑动距离 > 垂直滑动距离 → 翻页
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > _swipeThreshold) {
            if (dx < -20 && _currentPage < _totalPages - 1) {
                _goToPage(_currentPage + 1, true);
            } else if (dx > 20 && _currentPage > 0) {
                _goToPage(_currentPage - 1, true);
            }
        }
    }

    function _bindTouchEvents(wrapper) {
        if (!wrapper || wrapper._touchBound) return;
        wrapper._touchBound = true;
        wrapper.addEventListener('touchstart', _onTouchStart, { passive: true });
        wrapper.addEventListener('touchend', _onTouchEnd, { passive: true });
    }

    // ============================================================
    // 对外渲染入口
    // ============================================================

    function renderMasterStatus() {
        if (typeof gameState === 'undefined') return;
        var el = document.getElementById('master-status');
        if (!el) return;
        // [修复3] derived world state 实时计算
        var dws = (typeof StatSystem !== 'undefined') ? StatSystem.getDerivedWorldState() : {};
        var c = gameState.companyState;
        var s = gameState.socialState;
        var st = '\ud83c\udfad<strong>' + escapeHtml(gameState.masterName) + '</strong>\u00b7' + escapeHtml(gameState.identityType) + '<br>';
        for (var k in gameState.playerAttributes) {
            st += '<span style="background:var(--pink-light);padding:1px 5px;border-radius:6px;margin:1px;font-size:8px;">' + escapeHtml(k) + ':' + escapeHtml(gameState.playerAttributes[k]) + '</span>';
        }
        st += '<br><span style="background:var(--blue-light);padding:1px 5px;border-radius:6px;margin:1px;font-size:8px;">\u6c1b\u56f4:' + escapeHtml(dws.atmosphere) + ' \u7d27\u5f20:' + escapeHtml(dws.tension) + ' \u8206\u8bba:' + escapeHtml(dws.publicOpinion) + ' \u751f\u5b58\u538b:' + escapeHtml(dws.survivalPressure) + '</span>';
        st += '<br><span style="background:var(--lavender-light);padding:1px 5px;border-radius:6px;margin:1px;font-size:8px;">\u516c\u53f8:\u504f\u8892' + escapeHtml(c.favoritism) + ' \u7ba1\u63a7' + escapeHtml(c.strictness) + ' CP\u8425' + escapeHtml(c.cpMarketing) + ' \u5bb9\u5fcd' + escapeHtml(c.controversyLevel) + ' \u6dd8\u6c70' + escapeHtml(c.eliminationRate) + '</span>';
        st += '<br><span style="background:var(--peach-light);padding:1px 5px;border-radius:6px;margin:1px;font-size:8px;">\u7c89\u5708:' + escapeHtml(dws.fandomWar) + ' \u5a92\u4f53:' + escapeHtml(dws.mediaAttention) + ' \u8bba\u575b:' + escapeHtml(dws.forumChaos) + ' \u8def\u4eba:' + escapeHtml(dws.publicFavor) + '</span>';
        st += '<br><span style="background:var(--mint-light);padding:1px 5px;border-radius:6px;margin:1px;font-size:8px;">CP\u8d8b\u52bf:' + escapeHtml(dws.cpTrend) + '</span>';
        if (typeof safeSetHTML === 'function') { safeSetHTML(el, st); } else { el.innerHTML = st; }
    }

    /**
     * 渲染 NPC 网格 — PC 全量 / 移动端分页
     * @param {Array<number>} [dirtyNpcIds] - 增量更新的 NPC ID 数组
     *   - undefined/null/[]: 全量重建
     *   - [3, 7]: 增量更新指定 NPC
     */
    function renderNPCGrid(dirtyNpcIds) {
        if (typeof gameState === 'undefined') return;
        var grid = document.getElementById('npc-grid');
        if (!grid) return;

        if (_isMobile()) {
            // ---- 移动端：分页轮播 ----
            var wrapper = document.getElementById('npc-grid-wrapper');
            if (wrapper) _bindTouchEvents(wrapper);

            // 恢复 grid 的移动端样式（可能在 PC→Mobile 切换时需要）
            grid.classList.add('grid');

            _renderMobile(grid, dirtyNpcIds);
        } else {
            // ---- PC 端：全量 Grid ----
            // 清理移动端状态
            grid.style.transform = '';
            grid.style.transition = '';
            grid._mobilePaged = false;

            var dotsContainer = document.getElementById('npc-page-dots');
            if (dotsContainer) dotsContainer.classList.add('hidden');
            var label = document.getElementById('npc-page-label');
            if (label) label.classList.add('hidden');

            _renderPC(grid, dirtyNpcIds);
        }
    }

    // ---- 窗口大小变化时重新渲染 ----
    var _resizeDebounce = null;
    window.addEventListener('resize', function() {
        if (_resizeDebounce) clearTimeout(_resizeDebounce);
        _resizeDebounce = setTimeout(function() {
            _resizeDebounce = null;
            // PC↔移动端切换时全量重建
            renderNPCGrid(null);
        }, 250);
    }, { passive: true });

    // 保留旧全局函数
    window.renderMasterStatus = renderMasterStatus;
    window.renderNPCGrid = function(dirtyNpcIds) {
        renderNPCGrid(dirtyNpcIds);
    };

    if (typeof UIDispatcher !== 'undefined') {
        UIDispatcher.register('masterStatus', renderMasterStatus);
        UIDispatcher.register('npcGrid', renderNPCGrid, { supportsSubKey: true });
    }
})();
