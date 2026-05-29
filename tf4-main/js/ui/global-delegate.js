// === js/ui/global-delegate.js — 全局事件委托系统 v1 ===
// 核心职责：所有 UI 交互通过 document 级委托处理，无需给每个按钮单独绑定 onclick
// 移动端优化：1 个事件监听器替代 N 个，新 DOM 自动生效
//
// 用法：
//   <button data-action="actionName" data-param="value">点击</button>
//   在 actionMap 中注册: { 'actionName': function(el, event) { ... } }

(function(){
    'use strict';

    // ============================================================
    // Action Map — 所有 data-action 的处理函数
    // ============================================================

    var _actionMap = {};

    /**
     * 注册 action 处理函数
     * @param {string} action - data-action 的值
     * @param {Function} handler - 签名: function(el, event)
     *   el: 触发元素 (data-action 所在元素)
     *   event: 原始事件对象
     */
    function register(action, handler) {
        _actionMap[action] = handler;
    }

    /**
     * 批量注册
     * @param {Object} map - { 'actionName': handler, ... }
     */
    function registerAll(map) {
        Object.keys(map).forEach(function(key) {
            _actionMap[key] = map[key];
        });
    }

    // ============================================================
    // 核心委托逻辑
    // ============================================================

    function _handleClick(e) {
        // 向上查找最近的 [data-action] 元素
        var target = e.target.closest('[data-action]');
        if (!target) return;

        var action = target.getAttribute('data-action');
        if (!action) return;

        // 特殊处理：如果点击的是 collapse-header-extras 内的元素，且 action 是 toggleCollapse
        // 则跳过（不触发折叠），让 checkbox/label 等正常响应
        if (action === 'toggleCollapse') {
            var clickedInExtras = e.target.closest('.collapse-header-extras');
            if (clickedInExtras) {
                // 子元素（如 checkbox）已通过原生事件处理，不拦截
                return;
            }
        }

        // 支持 action:param 语法 (如 'quickAction:online_traffic')
        var handler;
        if (_actionMap[action]) {
            handler = _actionMap[action];
        } else {
            // 尝试前缀匹配 (如 'closeModal' 匹配 'closeModalOpenGossipLog')
            for (var key in _actionMap) {
                if (_actionMap.hasOwnProperty(key) && action.indexOf(key) === 0) {
                    handler = _actionMap[key];
                    break;
                }
            }
        }

        if (!handler) {
            // 未注册的 action，静默忽略（模态框内的 action 由 modal 委托处理）
            return;
        }

        try {
            handler(target, e);
        } catch(err) {
            console.error('[GlobalDelegate] action error:', action, err);
        }
    }

    function _handleKeydown(e) {
        // 折叠面板的键盘支持：Enter/Space on collapse header
        if (e.key === 'Enter' || e.key === ' ') {
            var target = e.target.closest('[data-action="toggleCollapse"]');
            if (!target) {
                // 也检查 collapse-header 元素
                target = e.target.closest('.collapse-header');
                if (target) {
                    var panel = target.closest('[data-collapse-panel]');
                    if (panel) {
                        var handler = _actionMap['toggleCollapse'];
                        if (handler) {
                            e.preventDefault();
                            handler(panel, e);
                        }
                    }
                }
                return;
            }
            e.preventDefault();
            var handler = _actionMap['toggleCollapse'];
            if (handler) handler(target, e);
        }
    }

    // ============================================================
    // 初始化
    // ============================================================

    var _inited = false;

    function init() {
        if (_inited) return;
        _inited = true;

        // 单一事件监听器
        document.addEventListener('click', _handleClick, false);
        document.addEventListener('keydown', _handleKeydown, false);

        // 注册内置 actions
        _registerBuiltins();
    }

    // ============================================================
    // 内置 actions
    // ============================================================

    function _registerBuiltins() {
        registerAll({

            // ---- 顶栏按钮 ----
            'topBar:feedback': function() { if (typeof openFeedbackBox === 'function') openFeedbackBox(); },
            'topBar:personal': function() { if (typeof openPersonalPage === 'function') openPersonalPage(); },
            'topBar:gossip':   function() { if (typeof openGossipLog === 'function') openGossipLog(); },
            'topBar:ranking':  function() { if (typeof openRankingBoard === 'function') openRankingBoard(); },
            'topBar:target':   function() { if (typeof openPrimaryTargetSelector === 'function') openPrimaryTargetSelector(); },
            'topBar:switch':   function() { if (typeof switchFansiteTarget === 'function') switchFansiteTarget(); },
            'topBar:chat':     function() { if (typeof openChatSelector === 'function') openChatSelector(); },
            'topBar:memories': function() { if (typeof openMemories === 'function') openMemories(); },
            'topBar:save':     function() { if (typeof saveGame === 'function') saveGame(); },
            'topBar:load':     function() { if (typeof loadGame === 'function') loadGame(); },
            'topBar:reset':    function() { if (typeof resetGame === 'function') resetGame(); },

            // ---- AI 配置 ----
            'toggleAiMode':     function() { if (typeof toggleAiMode === 'function') toggleAiMode(); },
            'toggleAiExpand':   function() { if (typeof toggleAiExpand === 'function') toggleAiExpand(); },

            // ---- 自定义行动 ----
            'submitCustomAction': function() { if (typeof submitCustomAction === 'function') submitCustomAction(); },

            // ---- 数据面板 ----
            'toggleDataPanel': function() { if (typeof toggleDataPanel === 'function') toggleDataPanel(); },

            // ---- 快捷行动 ----
            'quickAction:online_traffic':    function() { if (typeof executeQuickAction === 'function') executeQuickAction('online_traffic'); },
            'quickAction:resource_exchange': function() { if (typeof executeQuickAction === 'function') executeQuickAction('resource_exchange'); },
            'quickAction:intel_share':       function() { if (typeof executeQuickAction === 'function') executeQuickAction('intel_share'); },
            'quickAction:pr_plan':           function() { if (typeof executeQuickAction === 'function') executeQuickAction('pr_plan'); },

            // ---- 开始界面 ----
            'confirmRole:随行助理':  function() { if (typeof confirmRoleSelect === 'function') confirmRoleSelect('随行助理'); },
            'confirmRole:物料导演':  function() { if (typeof confirmRoleSelect === 'function') confirmRoleSelect('物料导演'); },
            'confirmRole:深度观察者': function() { if (typeof confirmRoleSelect === 'function') confirmRoleSelect('深度观察者'); },
            'showTrack:前线站姐':    function() { if (typeof showTrackDetail === 'function') showTrackDetail('前线站姐'); },
            'showTrack:同校同学':    function() { if (typeof showTrackDetail === 'function') showTrackDetail('同校同学'); },
            'showTraineeSelect':     function() { if (typeof showTraineeSelect === 'function') showTraineeSelect(); },

            // ---- 意见箱 ----
            'openFeedback': function() { if (typeof openFeedbackBox === 'function') openFeedbackBox(); },

            // ---- NPC 聊天（从卡片） ----
            'openChatFromCard': function(el) {
                var npcId = parseInt(el.getAttribute('data-npc-id'), 10);
                if (!isNaN(npcId) && typeof openChatFromCard === 'function') openChatFromCard(npcId);
            },

            // ---- 折叠面板 ----
            'toggleCollapse': function(el) {
                var panel = el.closest('[data-collapse-panel]');
                if (panel && typeof toggleCollapsePanel === 'function') {
                    toggleCollapsePanel(panel);
                }
            },

            // ---- 通用关闭弹窗 ----
            'closeModal': function() {
                if (typeof closeModal === 'function') {
                    closeModal(document.querySelector('.modal-overlay'));
                }
            }
        });
    }

    // ============================================================
    // 模态框内委托（保留现有逻辑，由 modal-manager 处理）
    // ============================================================

    /** 获取 actionMap 用于外部注册 */
    function getMap() { return _actionMap; }

    // ============================================================
    // 调试
    // ============================================================

    function listActions() {
        return Object.keys(_actionMap);
    }

    function stats() {
        return {
            registeredActions: Object.keys(_actionMap).length,
            delegated: true,     // 始终是委托模式
            clickListeners: 1,   // 只有一个 click listener
            keyListeners: 1      // 只有一个 keydown listener
        };
    }

    // DOM 就绪自动初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // 公开 API
    window.GlobalDelegate = {
        register: register,
        registerAll: registerAll,
        getMap: getMap,
        listActions: listActions,
        stats: stats,
        init: init
    };
})();
