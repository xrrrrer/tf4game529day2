// === js/ui/update-pipeline.js — 分阶段 UI 更新调度器 v1 ===
// 核心职责：将 AI 回合返回后的 UI 更新拆分为多个阶段，避免主线程长阻塞
//
// 阶段定义（优先级从高到低）：
//   critical — 立即同步执行（用户必须立刻看到的内容）
//   high     — 下一帧（~16ms 后），交互元素
//   normal   — 第2帧（~32ms 后），数据面板更新
//   low      — 第3帧（~48ms 后），装饰性更新
//   idle     — requestIdleCallback，非关键通知
//
// 移动端：阶段间隔翻倍（32ms/帧），给低端设备更多喘息时间

var UpdatePipeline = (function(){
    'use strict';

    var STAGES = ['critical', 'high', 'normal', 'low', 'idle'];
    var _queues = {};          // stage → [fn, fn, ...]
    var _flushQueue = [];      // [{ stage, fn }] — UIDispatcher.flushAll 调度队列
    var _running = false;
    var _currentStageIdx = -1;
    var _timerId = null;

    // 初始化队列
    STAGES.forEach(function(s) { _queues[s] = []; });

    function _isMobile() {
        return window.innerWidth < 1024;
    }

    /** 每个阶段之间的间隔(ms) */
    function _stageGap() {
        // 移动端：2帧间隔 = 32ms；PC：1帧 = 16ms
        return _isMobile() ? 32 : 16;
    }

    // ============================================================
    // PUBLIC API
    // ============================================================

    /**
     * 调度一个回调到指定阶段执行
     * @param {'critical'|'high'|'normal'|'low'|'idle'} stage
     * @param {Function} fn
     */
    function schedule(stage, fn) {
        if (typeof fn !== 'function') return;
        if (STAGES.indexOf(stage) === -1) stage = 'normal';
        _queues[stage].push(fn);

        // critical 阶段立即执行（不等待）
        if (stage === 'critical') {
            _flushStage('critical');
            return;
        }

        // 如果 pipeline 未在运行，启动
        if (!_running) _start();
    }

    /**
     * 调度 UIDispatcher.flushAll() 在指定阶段执行
     * 多次调用同一阶段会自动合并（只执行一次）
     */
    function scheduleFlush(stage) {
        if (STAGES.indexOf(stage) === -1) stage = 'normal';

        // 去重：同一阶段只需一次 flushAll
        for (var i = 0; i < _flushQueue.length; i++) {
            if (_flushQueue[i].stage === stage) return;
        }

        _flushQueue.push({
            stage: stage,
            fn: function() {
                if (typeof UIDispatcher !== 'undefined') {
                    UIDispatcher.flushAll();
                }
            }
        });

        if (!_running) _start();
    }

    /**
     * 取消所有待执行的调度（回合切换时调用）
     */
    function cancel() {
        _running = false;
        _currentStageIdx = -1;
        if (_timerId) { clearTimeout(_timerId); _timerId = null; }
        STAGES.forEach(function(s) { _queues[s] = []; });
        _flushQueue = [];
    }

    /**
     * 调试：查看当前队列状态
     */
    function debug() {
        var result = { running: _running, currentStage: _currentStageIdx >= 0 ? STAGES[_currentStageIdx] : null };
        STAGES.forEach(function(s) {
            result[s] = _queues[s].length;
        });
        result._flushQueue = _flushQueue.map(function(f) { return f.stage; });
        return result;
    }

    // ============================================================
    // 内部引擎
    // ============================================================

    function _start() {
        if (_running) return;
        _running = true;
        _currentStageIdx = -1;

        // critical 已在 schedule 中立即执行，从 high 开始
        _currentStageIdx = 0; // 下一个要处理的阶段从 high 开始（critical已处理）
        _scheduleNextStage();
    }

    function _scheduleNextStage() {
        var self = this;
        var gap = _stageGap();

        if (_isMobile()) {
            // 移动端：setTimeout + rAF 确保浏览器有足够空闲
            _timerId = setTimeout(function() {
                _timerId = null;
                requestAnimationFrame(function() {
                    _processNextStage();
                });
            }, gap);
        } else {
            // PC：直接下一帧
            _timerId = null;
            requestAnimationFrame(function() {
                _processNextStage();
            });
        }
    }

    function _processNextStage() {
        if (!_running) return;

        // 跳过已处理的 critical 阶段
        while (_currentStageIdx < STAGES.length) {
            var stageName = STAGES[_currentStageIdx];
            if (stageName === 'critical') { _currentStageIdx++; continue; }
            break;
        }

        if (_currentStageIdx >= STAGES.length) {
            _finish();
            return;
        }

        var stageName = STAGES[_currentStageIdx];

        // 先处理 flushAll 调度
        _flushQueue.forEach(function(item) {
            if (item.stage === stageName) {
                try { item.fn(); } catch(e) { console.error('[UpdatePipeline] flush error:', e); }
            }
        });
        // 移除已处理的 flush 项
        _flushQueue = _flushQueue.filter(function(item) { return item.stage !== stageName; });

        // 处理自定义回调
        _flushStage(stageName);

        _currentStageIdx++;

        // idle 阶段用 requestIdleCallback
        if (stageName === 'idle' || _currentStageIdx >= STAGES.length) {
            _finish();
            return;
        }

        // 调度下一阶段
        _scheduleNextStage();
    }

    function _flushStage(stageName) {
        var batch = _queues[stageName];
        if (batch.length === 0) return;
        _queues[stageName] = [];

        for (var i = 0; i < batch.length; i++) {
            try { batch[i](); } catch(e) {
                console.error('[UpdatePipeline] stage error:', stageName, e);
            }
        }
    }

    function _finish() {
        // 处理 idle 阶段
        var idleCallbacks = _queues['idle'];
        if (idleCallbacks.length > 0) {
            _queues['idle'] = [];
            var runIdle = function(deadline) {
                var i = 0;
                while (i < idleCallbacks.length && (deadline.timeRemaining() > 1 || deadline.didTimeout)) {
                    try { idleCallbacks[i](); } catch(e) { console.error('[UpdatePipeline] idle error:', e); }
                    i++;
                }
                // 剩余的 idle 回调解散（不重要）
            };
            if (typeof requestIdleCallback === 'function') {
                requestIdleCallback(runIdle, { timeout: 2000 });
            } else {
                // 不支持 requestIdleCallback 的环境，用 setTimeout
                setTimeout(function() {
                    idleCallbacks.forEach(function(fn) { try { fn(); } catch(e) {} });
                }, 100);
            }
        }

        _running = false;
        _currentStageIdx = -1;
        _flushQueue = [];
    }

    return {
        schedule: schedule,
        scheduleFlush: scheduleFlush,
        cancel: cancel,
        debug: debug,
        STAGES: STAGES
    };
})();
