// === js/modal-manager.js — 弹窗系统 ===
// 从 core.js 提取，栈式弹窗管理 + ESC 关闭 + 队列

const ModalManager = {
    _stack: [],
    _queue: [],
    _scrollY: 0,
    _baseZ: 1000,
    _escHandler: null,

    _ensureEsc(){
        if(!this._escHandler){
            this._escHandler = function(e){
                if(e.key === 'Escape' && ModalManager._stack.length > 0){
                    e.preventDefault();
                    ModalManager.close();
                }
            };
            document.addEventListener('keydown', this._escHandler);
        }
    },

    _lockBody(){
        if(this._stack.length === 0){
            this._scrollY = window.scrollY;
            document.body.style.overflow = 'hidden';
            document.body.style.position = 'fixed';
            document.body.style.width = '100%';
            document.body.style.top = -this._scrollY + 'px';
        }
    },

    _unlockBody(){
        if(this._stack.length <= 1){
            document.body.style.overflow = '';
            document.body.style.position = '';
            document.body.style.width = '';
            document.body.style.top = '';
            window.scrollTo(0, this._scrollY);
        }
    },

    _build(title, content){
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('role', 'dialog');
        overlay.style.zIndex = this._baseZ + this._stack.length * 10;

        const box = document.createElement('div');
        box.className = 'modal-box';
        box.setAttribute('tabindex', '-1');

        const closeBtn = document.createElement('button');
        closeBtn.className = 'close-btn';
        closeBtn.textContent = '\u2715';
        closeBtn.setAttribute('data-action', 'closeModal');
        closeBtn.setAttribute('aria-label', '\u5173\u95ed');

        const h3 = document.createElement('h3');
        h3.textContent = title;

        const contentDiv = document.createElement('div');
        if(typeof content === 'string'){
            if(typeof safeSetHTML === 'function'){
                safeSetHTML(contentDiv, content);
            } else {
                contentDiv.innerHTML = content;
            }
        } else if(content instanceof Node){
            contentDiv.appendChild(content);
        } else {
            contentDiv.textContent = String(content);
        }

        box.appendChild(closeBtn);
        box.appendChild(h3);
        box.appendChild(contentDiv);
        overlay.appendChild(box);

        overlay.addEventListener('click', function(e){
            if(e.target === overlay) ModalManager.close(overlay);
        });
        overlay.addEventListener('touchmove', function(e){
            if(e.target === overlay) e.preventDefault();
        }, {passive: false});

        return overlay;
    },

    open(title, content){
        this._ensureEsc();
        if(this._stack.length > 0){
            this._queue.push({title: title, content: content});
            return;
        }
        this._lockBody();
        const overlay = this._build(title, content);
        const container = document.getElementById('modal-container');
        container.appendChild(overlay);
        this._stack.push(overlay);
        setTimeout(function(){
            const box = overlay.querySelector('.modal-box');
            if(box) box.focus();
        }, 100);
    },

    close(overlay){
        if(overlay){
            const idx = this._stack.indexOf(overlay);
            if(idx !== -1){
                this._stack.splice(idx, 1);
            } else {
                overlay.remove();
                return;
            }
            overlay.remove();
        } else if(this._stack.length > 0){
            const top = this._stack.pop();
            top.remove();
        } else {
            return;
        }
        this._unlockBody();
        if(this._queue.length > 0){
            const next = this._queue.shift();
            setTimeout(() => this.open(next.title, next.content), 200);
        }
        if(this._stack.length === 0 && this._escHandler){
            document.removeEventListener('keydown', this._escHandler);
            this._escHandler = null;
        }
    },

    closeAll(){
        while(this._stack.length > 0){
            const top = this._stack.pop();
            top.remove();
        }
        this._queue = [];
        this._unlockBody();
        if(this._escHandler){
            document.removeEventListener('keydown', this._escHandler);
            this._escHandler = null;
        }
    }
};

// 旧签名兼容包装
function openModal(title, content){ ModalManager.open(title, content); }
function closeModal(overlay){ ModalManager.close(overlay || null); }
function closeAllModals(){ ModalManager.closeAll(); }
// modalQueue 兼容（仅供可能的外部引用）
let modalQueue = ModalManager._queue;
