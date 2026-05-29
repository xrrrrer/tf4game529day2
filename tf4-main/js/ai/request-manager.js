// === js/ai/request-manager.js — AI 请求管理器 v1 ===
// 职责：超时控制、请求取消、Token 验证、重试
// 不负责：状态机（由 round-state.js 管理）

var AIRequestManager = (function(){
    'use strict';

    var DEFAULT_TIMEOUT = 8000;  // 8秒超时（移动端友好）

    /**
     * 发起受控的 AI 请求
     * @param {number} token - 回合令牌
     * @param {Function} requestFn - 返回 Promise<string> 的请求函数
     * @param {object} [opts]
     * @param {number} [opts.timeout] - 超时毫秒数，默认 8000
     * @param {number} [opts.maxRetries] - 最大重试次数，默认 0
     * @returns {Promise<{state:'success'|'timeout'|'error', data:string|null, token:number}>}
     */
    function send(token, requestFn, opts) {
        opts = opts || {};
        var timeoutMs = opts.timeout || DEFAULT_TIMEOUT;
        var maxRetries = opts.maxRetries || 0;

        return _doRequest(token, requestFn, timeoutMs, maxRetries);
    }

    function _doRequest(token, requestFn, timeoutMs, retriesLeft) {
        return new Promise(function(resolve) {
            var done = false;
            var timeoutId = null;

            // 超时定时器
            timeoutId = setTimeout(function() {
                if (done) return;
                done = true;
                console.warn('[AIRequestManager] 请求超时 (' + timeoutMs + 'ms), token=' + token);
                resolve({ state: 'timeout', data: null, token: token });
            }, timeoutMs);

            // 发起请求
            requestFn()
                .then(function(result) {
                    if (done) return;
                    done = true;
                    clearTimeout(timeoutId);

                    var text = (typeof result === 'string') ? result :
                               (result && result.narrative) ? result.narrative :
                               (result && result.text) ? result.text : String(result || '');

                    if (!text || text.trim().length < 20) {
                        // AI 返回空或太短 → 视为错误
                        console.warn('[AIRequestManager] AI 返回内容过短, token=' + token);
                        resolve({ state: 'error', data: null, token: token, reason: 'empty_response' });
                        return;
                    }

                    resolve({ state: 'success', data: text, token: token });
                })
                .catch(function(err) {
                    if (done) return;
                    done = true;
                    clearTimeout(timeoutId);

                    if (err && err.name === 'AbortError') {
                        console.warn('[AIRequestManager] 请求被取消, token=' + token);
                        resolve({ state: 'cancelled', data: null, token: token });
                        return;
                    }

                    // 重试
                    if (retriesLeft > 0) {
                        console.warn('[AIRequestManager] 请求失败，重试中... (' + retriesLeft + '次剩余), token=' + token, err.message);
                        resolve(_doRequest(token, requestFn, timeoutMs, retriesLeft - 1));
                        return;
                    }

                    console.error('[AIRequestManager] 请求最终失败, token=' + token, err.message);
                    resolve({ state: 'error', data: null, token: token, reason: err.message });
                });
        });
    }

    return { send: send, DEFAULT_TIMEOUT: DEFAULT_TIMEOUT };
})();
