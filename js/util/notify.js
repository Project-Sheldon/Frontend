// Lumen toasts. window.Notify(message, type, duration, options)
// type: success | error | warning | info. options: { title, action: { label, onClick } }
(function () {
    'use strict';
    const containerId = 'notify-container';
    let container = null;

    const TONES = {
        success: { a: '#9be8c0', b: '#3f9e74', icon: '<path d="M20 6L9 17l-5-5"/>' },
        error:   { a: '#ffb1a3', b: '#c2564a', icon: '<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>' },
        warning: { a: '#f2d8a8', b: '#c79d61', icon: '<path d="M12 9v4.5M12 17.5h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>' },
        info:    { a: '#f2d8a8', b: '#c79d61', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4.5M12 16h.01"/>' }
    };

    function getContainer()
    {
        if(!container || !container.isConnected)
        {
            container = document.getElementById(containerId);
            if(!container)
            {
                container = document.createElement('div');
                container.id = containerId;
                document.body.appendChild(container);
            }
        }
        return container;
    }

    function removeNotification(el)
    {
        if(!el || !el.parentElement || el.classList.contains('is-out')) return;
        el.classList.add('is-out');
        setTimeout(function () { el.remove(); }, 260);
    }

    function createNotification(message, type, duration, options)
    {
        type = (type && TONES[type]) ? type : 'info';
        const tone = TONES[type];
        const opts = (options && typeof options === 'object') ? options : {};

        const el = document.createElement('div');
        el.className = 'lumen-toast';
        el.setAttribute('role', type === 'error' ? 'alert' : 'status');
        el.dataset.type = type;
        el.style.setProperty('--toast-a', tone.a);
        el.style.setProperty('--toast-b', tone.b);

        const icon = document.createElement('span');
        icon.className = 'lumen-toast-icon';
        icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + tone.icon + '</svg>';

        const body = document.createElement('div');
        body.className = 'lumen-toast-body';
        if(opts.title)
        {
            const title = document.createElement('div');
            title.className = 'lumen-toast-title';
            title.textContent = opts.title;
            body.appendChild(title);
        }
        const msg = document.createElement('div');
        msg.className = 'lumen-toast-msg';
        msg.textContent = message == null ? '' : String(message);
        body.appendChild(msg);

        el.append(icon, body);

        if(opts.action && opts.action.label)
        {
            const act = document.createElement('button');
            act.type = 'button';
            act.className = 'lumen-toast-action';
            act.textContent = opts.action.label;
            act.addEventListener('click', function (e)
            {
                e.stopPropagation();
                try { if(typeof opts.action.onClick === 'function') opts.action.onClick(); } catch (err) {}
                removeNotification(el);
            });
            el.appendChild(act);
        }

        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'lumen-toast-x';
        close.setAttribute('aria-label', 'Dismiss');
        close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
        close.addEventListener('click', function (e) { e.stopPropagation(); removeNotification(el); });
        el.appendChild(close);

        el.addEventListener('click', function () { removeNotification(el); });

        let timer = null;
        let remaining = Number(duration) > 0 ? Number(duration) : 0;
        let startedAt = 0;
        const start = function ()
        {
            if(!remaining) return;
            startedAt = Date.now();
            timer = setTimeout(function () { removeNotification(el); }, remaining);
        };
        const pause = function ()
        {
            if(!timer) return;
            clearTimeout(timer);
            timer = null;
            remaining = Math.max(600, remaining - (Date.now() - startedAt));
        };
        el.addEventListener('mouseenter', pause);
        el.addEventListener('mouseleave', start);
        start();

        getContainer().appendChild(el);
        return el;
    }

    function ensureStyles()
    {
        if(document.getElementById('lumen-toast-styles')) return;
        const css =
            '#notify-container{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10000;' +
                'display:flex;flex-direction:column;align-items:center;gap:10px;width:min(470px,calc(100vw - 28px));' +
                'pointer-events:none;font-family:Inter,system-ui,-apple-system,sans-serif}' +
            '@media(max-width:640px){#notify-container{bottom:12px;gap:8px}}' +
            '.lumen-toast{pointer-events:auto;width:100%;box-sizing:border-box;display:flex;align-items:center;gap:14px;' +
                'padding:14px 14px 14px 14px;border-radius:24px;cursor:pointer;position:relative;' +
                'background:linear-gradient(180deg,rgba(44,36,26,.94),rgba(24,20,15,.96));' +
                'border:1px solid color-mix(in srgb,var(--toast-a) 32%,rgba(255,255,255,.08));' +
                'box-shadow:0 28px 64px rgba(0,0,0,.6),0 0 40px color-mix(in srgb,var(--toast-b) 20%,transparent),inset 0 1px 0 rgba(255,255,255,.07);' +
                'backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);' +
                'animation:lumenToastIn .42s cubic-bezier(.22,1,.36,1) both;transition:opacity .24s ease,transform .24s ease}' +
            '.lumen-toast.is-out{opacity:0;transform:translateY(10px) scale(.97)}' +
            '@keyframes lumenToastIn{from{opacity:0;transform:translateY(14px) scale(.97)}}' +
            '.lumen-toast-icon{width:42px;height:42px;flex:none;border-radius:999px;display:flex;align-items:center;justify-content:center;' +
                'background:linear-gradient(140deg,var(--toast-a),var(--toast-b));color:#1a1208;' +
                'box-shadow:0 8px 20px color-mix(in srgb,var(--toast-b) 35%,transparent)}' +
            '.lumen-toast-icon svg{width:18px;height:18px}' +
            '.lumen-toast-body{flex:1;min-width:0}' +
            '.lumen-toast-title{font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-size:13.5px;font-weight:600;color:#fbf6ee;line-height:1.25}' +
            '.lumen-toast-msg{font-size:12.5px;line-height:1.45;color:#c9beae;margin-top:1px;overflow-wrap:anywhere}' +
            '.lumen-toast-action{flex:none;height:34px;padding:0 15px;border-radius:999px;border:0;cursor:pointer;' +
                'background:linear-gradient(120deg,#f5e2bd,#c79d61);color:#1a1208;font-family:inherit;font-size:11.5px;font-weight:700;' +
                'transition:filter .2s,transform .2s}' +
            '.lumen-toast-action:hover{filter:brightness(1.06);transform:translateY(-1px)}' +
            '.lumen-toast-x{flex:none;width:28px;height:28px;border-radius:999px;border:0;background:transparent;color:#8d8374;cursor:pointer;' +
                'display:flex;align-items:center;justify-content:center;transition:background .2s,color .2s}' +
            '.lumen-toast-x:hover{background:rgba(255,255,255,.07);color:#fff}' +
            '.lumen-toast-x svg{width:13px;height:13px}' +
            '@media(prefers-reduced-motion:reduce){.lumen-toast{animation:none;transition:none}}';
        const style = document.createElement('style');
        style.id = 'lumen-toast-styles';
        style.textContent = css;
        (document.head || document.documentElement).appendChild(style);
    }

    ensureStyles();

    window.Notify = function (message, type, duration, options)
    {
        if(typeof message === 'object' && message !== null)
        {
            return createNotification(message.message, message.type, message.duration === undefined ? 4500 : message.duration,
                { title: message.title, action: message.action });
        }
        return createNotification(message, type, duration === undefined ? 4500 : duration, options);
    };

    window.NotifySuccess = function (message, duration, options) { return window.Notify(message, 'success', duration, options); };
    window.NotifyError = function (message, duration, options) { return window.Notify(message, 'error', duration, options); };
    window.NotifyWarning = function (message, duration, options) { return window.Notify(message, 'warning', duration, options); };
    window.NotifyInfo = function (message, duration, options) { return window.Notify(message, 'info', duration, options); };
})();
