// === js/ai/round-pipeline.js — AI 回合管线 v1 ===
// 职责：统一管理 AI 回合的完整生命周期
//   idle → loading → (success | fallback | error) → rendering
//
// 设计原则：
//   1. 单并发：同一时刻只有 1 个活跃回合
//   2. 超时 8 秒自动 fallback
//   3. Token 验证防止旧响应覆盖新 UI
//   4. 分阶段渲染避免主线程阻塞

var RoundPipeline = (function(){
    'use strict';

    var STATE = { IDLE: 'idle', LOADING: 'loading', SUCCESS: 'success', FALLBACK: 'fallback', ERROR: 'error' };

    var _state = STATE.IDLE;
    var _currentToken = 0;
    var _timeoutId = null;
    var _abortController = null;
    var _loadingOverlay = null;

    function _getState() { return _state; }
    function _getToken() { return _currentToken; }

    // ============================================================
    // 公开 API
    // ============================================================

    /**
     * 执行一个完整的 AI 回合
     * @param {object} round — { title, phase, identityType, trackOptions, storyBox, storyContent, optsBox }
     */
    function execute(round) {
        // 1. 取消旧回合
        cancel();

        // 2. 状态 → loading
        _state = STATE.LOADING;
        _currentToken = ++_roundToken;  // 复用全局 _roundToken

        // 3. 显示 loading UI
        _showLoading(round.storyBox, round.storyContent, round.title);

        // 4. 如果是 AI 模式 + 已配置 → AI 请求
        if (gameState.isAiMode && gameState.aiConfigured) {
            _executeAI(round);
        } else {
            // 单机模式 → 直接 fallback
            _doFallback(round, '\u5355\u673a\u6a21\u5f0f');
        }
    }

    /** 取消当前回合（新回合开始或重置时调用） */
    function cancel() {
        if (_state === STATE.IDLE) return;

        // 取消 HTTP 请求
        if (_abortController) {
            _abortController.abort();
            _abortController = null;
        }

        // 取消超时定时器
        if (_timeoutId) {
            clearTimeout(_timeoutId);
            _timeoutId = null;
        }

        // 注意：不取消 UpdatePipeline！
        // 上一轮的选项渲染可以继续完成，新回合的 renderAllOptions 会覆盖

        _hideLoading();
        _state = STATE.IDLE;
    }

    function getState() { return _state; }
    function isActive() { return _state === STATE.LOADING; }

    // ============================================================
    // 内部：AI 请求路径
    // ============================================================

    function _executeAI(round) {
        var myToken = _currentToken;
        _abortController = new AbortController();

        // 超时 fallback（8秒）
        _timeoutId = setTimeout(function() {
            if (_state !== STATE.LOADING || _currentToken !== myToken) return;
            console.warn('[RoundPipeline] AI 超时 (8s), token=' + myToken);
            _doFallback(round, 'timeout');
        }, 8000);

        // 构建 action notes
        var actionNotes = (round.trackOptions || []).map(function(o) { return o.text; });

        // 选择 AI 生成函数
        var aiFn;
        if (typeof generateAIScene === 'function') {
            aiFn = function() {
                var ctx = { phase: round.phase, round: gameState.roundCount, identityType: round.identityType };
                return generateAIScene(actionNotes, ctx);
            };
        } else {
            aiFn = function() { return AIService.plot(actionNotes); };
        }

        // 发起请求
        if (typeof AIRequestManager !== 'undefined') {
            AIRequestManager.send(myToken, aiFn, { timeout: 7000, maxRetries: 1 })
                .then(function(result) { _handleAIResult(result, round, myToken); });
        } else {
            // 回退：直接调用
            aiFn()
                .then(function(result) {
                    _handleAIResult({ state: 'success', data: result, token: myToken }, round, myToken);
                })
                .catch(function(err) {
                    _handleAIResult({ state: 'error', data: null, token: myToken, reason: err.message }, round, myToken);
                });
        }
    }

    function _handleAIResult(result, round, myToken) {
        // Token 验证
        if (myToken !== _currentToken) {
            console.warn('[RoundPipeline] 丢弃过期响应, token=' + myToken + ', current=' + _currentToken);
            return;
        }

        // 清除超时
        if (_timeoutId) { clearTimeout(_timeoutId); _timeoutId = null; }

        if (result.state === 'success' && result.data) {
            _state = STATE.SUCCESS;
            _renderResult(round, result.data, false, myToken);
        } else if (result.state === 'timeout' || result.state === 'cancelled') {
            _doFallback(round, result.state);
        } else {
            // error
            _doFallback(round, result.reason || 'error');
        }
    }

    // ============================================================
    // 内部：Fallback 路径
    // ============================================================

    function _doFallback(round, reason) {
        if (_currentToken !== _getToken()) return;
        _state = STATE.FALLBACK;

        var fallbackResult;
        if (typeof FallbackEngine !== 'undefined') {
            fallbackResult = FallbackEngine.generate({
                phase: round.phase,
                identityType: round.identityType,
                title: round.title
            });
        } else {
            fallbackResult = {
                narrative: (typeof getSafeNarrative === 'function') ?
                    getSafeNarrative(round.phase, '') : '\u65e5\u5e38\u8bad\u7ec3\u7ee7\u7eed\u63a8\u8fdb\u3002',
                degraded: true,
                source: 'fallback'
            };
        }

        console.log('[RoundPipeline] Fallback (' + (reason || 'unknown') + '), token=' + _currentToken);
        _renderResult(round, fallbackResult.narrative || fallbackResult, true, _currentToken);
    }

    // ============================================================
    // 内部：渲染
    // ============================================================

    function _renderResult(round, narrative, degraded, myToken) {
        // Token 最终验证
        if (myToken !== _currentToken) return;

        _hideLoading();

        try {
            // 提取纯文本
            var cleanNarrative = (typeof stripAIJson === 'function') ?
                stripAIJson(String(narrative || '')) : String(narrative || '');

            // 确保至少有内容
            if (!cleanNarrative || cleanNarrative.length < 5) {
                cleanNarrative = '\u8bad\u7ec3\u7ee7\u7eed\u63a8\u8fdb\uff0c\u65e5\u5e38\u5411\u524d\u6d41\u52a8\u3002';
            }

            // Stage CRITICAL (立即): 剧情文本
            if (round.storyBox) {
                round.storyBox.className = 'story-box';
                if (degraded) round.storyBox.classList.add('fallback');
            }
            if (round.storyContent) {
                round.storyContent.innerHTML = '<strong>' + escapeHtml(String(round.title || '')) + '</strong><br><br>' +
                    textToHtml(cleanNarrative);
            }
        } catch(e) {
            console.error('[RoundPipeline] render error:', e);
            // 兜底：至少显示标题
            if (round.storyContent) {
                round.storyContent.innerHTML = '<strong>' + escapeHtml(String(round.title || '')) + '</strong><br><br>\u65e5\u5e38\u8bad\u7ec3\u7ee7\u7eed\u63a8\u8fdb\u3002';
            }
        }

        // 分阶段渲染（通过 UpdatePipeline）
        if (typeof UpdatePipeline !== 'undefined') {
            UpdatePipeline.schedule('high', function() {
                try {
                    if (typeof renderAllOptions === 'function' && round.optsBox) {
                        renderAllOptions(round.optsBox, round.trackOptions);
                    }
                    if (typeof updateQuickStats === 'function') {
                        updateQuickStats();
                    }
                    if (typeof UIDispatcher !== 'undefined') {
                        UIDispatcher.markDirty('topBar');
                        UIDispatcher.markDirty('quickStats');
                    }
                } catch(e) {
                    console.error('[RoundPipeline] high stage error:', e);
                }
            });
            UpdatePipeline.scheduleFlush('normal');
        } else {
            try {
                if (typeof renderAllOptions === 'function' && round.optsBox) {
                    renderAllOptions(round.optsBox, round.trackOptions);
                }
                if (typeof updateQuickStats === 'function') updateQuickStats();
            } catch(e) {
                console.error('[RoundPipeline] sync render error:', e);
            }
        }
    }

    // ============================================================
    // Loading UI
    // ============================================================

    function _showLoading(storyBox, storyContent, title) {
        storyBox.className = 'story-box ai-loading';
        storyContent.innerHTML =
            '<strong>' + escapeHtml(title || '') + '</strong>' +
            '<br><br>' +
            '<div class="loading-skeleton">' +
                '<div class="skel-line skel-line--long"></div>' +
                '<div class="skel-line skel-line--medium"></div>' +
                '<div class="skel-line skel-line--short"></div>' +
                '<div class="skel-line skel-line--long"></div>' +
                '<div class="skel-line skel-line--medium"></div>' +
            '</div>' +
            '<div style="text-align:center;margin-top:10px;font-size:9px;color:var(--text-light);">' +
                '\ud83e\udd16 AI\u6b63\u5728\u4e3a\u4f60\u7f16\u7ec7\u5267\u60c5...' +
            '</div>';
    }

    function _hideLoading() {
        // loading 状态在 _renderResult 中通过重新设置 innerHTML 自然清除
    }

    return {
        execute: execute,
        cancel: cancel,
        getState: getState,
        isActive: isActive,
        STATE: STATE
    };
})();
