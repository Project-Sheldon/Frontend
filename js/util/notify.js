// Lumen toasts. window.Notify(message, type, duration, options)
// type: success | error | warning | info. options: { title, action: { label, onClick } }
(function () {
    'use strict';
    const containerId = 'notify-container';
    let container = null;

    // Solid glyphs with the detail knocked out in the chip colour – crisp at 18px and
    // flatter than a stroked outline over a tinted square.
    const TONES = {
        success: { fg: '#7ee2a8', icon: '<circle cx="12" cy="12" r="10" fill="currentColor"/><path class="tcut" d="m7.7 12.4 2.8 2.8 5.8-6.1"/>' },
        error:   { fg: '#f0a79a', icon: '<circle cx="12" cy="12" r="10" fill="currentColor"/><path class="tcut" d="M8.9 8.9l6.2 6.2M15.1 8.9l-6.2 6.2"/>' },
        warning: { fg: '#e6c38a', icon: '<path fill="currentColor" d="M12 2.9c.8 0 1.5.4 1.9 1.1l7.9 13.8c.8 1.4-.2 3.2-1.9 3.2H4.1c-1.7 0-2.7-1.8-1.9-3.2L10.1 4c.4-.7 1.1-1.1 1.9-1.1z"/><path class="tcut" d="M12 9.2v4.4"/><circle class="tfill" cx="12" cy="16.7" r="1.25"/>' },
        info:    { fg: '#c9c2b6', icon: '<circle cx="12" cy="12" r="10" fill="currentColor"/><circle class="tfill" cx="12" cy="8.2" r="1.3"/><path class="tcut" d="M12 11.3v4.8"/>' }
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
        el.style.setProperty('--toast-fg', tone.fg);

        const icon = document.createElement('span');
        icon.className = 'lumen-toast-icon';
        icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + tone.icon + '</svg>';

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

        // No close button: toasts dismiss on click, via their action, or on their own.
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
                'display:flex;flex-direction:column;align-items:center;gap:10px;width:min(460px,calc(100vw - 28px));' +
                'pointer-events:none;font-family:Inter,system-ui,-apple-system,sans-serif}' +
            '@media(max-width:640px){#notify-container{bottom:12px;gap:8px}}' +
            '.lumen-toast{pointer-events:auto;width:100%;box-sizing:border-box;display:flex;align-items:center;gap:12px;' +
                'padding:12px 12px 12px 13px;border-radius:16px;cursor:pointer;position:relative;' +
                'background:#141414;border:1px solid rgba(255,255,255,.09);' +
                'box-shadow:0 16px 40px rgba(0,0,0,.42);' +
                'animation:lumenToastIn .26s cubic-bezier(.22,1,.36,1) both;transition:opacity .22s ease,transform .22s ease}' +
            '.lumen-toast.is-out{opacity:0;transform:translateY(8px)}' +
            '@keyframes lumenToastIn{from{opacity:0;transform:translateY(10px)}}' +
            '.lumen-toast-icon{width:34px;height:34px;flex:none;display:flex;align-items:center;justify-content:center;' +
                'background:none;border:0;color:var(--toast-fg)}' +
            '.lumen-toast-icon svg{width:24.3px;height:24.3px;display:block}' +
            '.lumen-toast-icon .tcut{fill:none;stroke:#141414;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}' +
            '.lumen-toast-icon .tfill{fill:#141414}' +
            '.lumen-toast-body{flex:1;min-width:0}' +
            '.lumen-toast-title{font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-size:13px;font-weight:600;color:#f4f2ee;line-height:1.3;letter-spacing:-.005em}' +
            '.lumen-toast-msg{font-size:12.5px;line-height:1.45;color:#c7c1b7;margin-top:2px;overflow-wrap:anywhere}' +
            '.lumen-toast-title + .lumen-toast-msg{color:#9c9488}' +
            '.lumen-toast-action{flex:none;height:32px;padding:0 13px;border-radius:9px;border:0;cursor:pointer;' +
                'background:#f2f2f2;color:#0d0d0d;font-family:inherit;font-size:12px;font-weight:700;' +
                'transition:background .18s ease,transform .18s ease}' +
            '.lumen-toast-action:hover{background:#fff;transform:translateY(-1px)}' +
            '@media(prefers-reduced-motion:reduce){.lumen-toast{animation:none;transition:none}.lumen-toast-action{transition:none}.lumen-toast-action:hover{transform:none}}';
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
