// Shared site helpers: admin-style hover notes and safe popup outside-click
// dismissal (a drag that starts inside a popup and ends outside must not close it).
(function () {
    'use strict';

    function escapeHtml(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    var tip = null;
    var current = null;
    var inited = false;

    function ensureTip() {
        if (tip) return tip;
        tip = document.getElementById('licTip');
        if (!tip) {
            tip = document.createElement('div');
            tip.id = 'licTip';
            tip.setAttribute('role', 'tooltip');
            document.body.appendChild(tip);
        }
        return tip;
    }

    function hide() {
        current = null;
        if (tip) tip.classList.remove('show');
    }

    function place(x, y) {
        var t = ensureTip();
        var pad = 12;
        var r = t.getBoundingClientRect();
        t.style.left = Math.max(pad, Math.min(x + 14, window.innerWidth - r.width - pad)) + 'px';
        t.style.top = Math.max(pad, Math.min(y + 16, window.innerHeight - r.height - pad)) + 'px';
    }

    function onOver(e) {
        var el = e.target && e.target.closest ? e.target.closest('[data-tip-title],[title]') : null;
        if (!el || !el.isConnected) return;
        if (el.hasAttribute('data-no-tip')) return;
        if (!el.hasAttribute('data-tip-title') && el.hasAttribute('title')) {
            var native = (el.getAttribute('title') || '').trim();
            if (!native) return;
            el.setAttribute('data-tip-body', native);
            el.removeAttribute('title');
            if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', native);
        }
        var title = (el.getAttribute('data-tip-title') || '').trim();
        var body = (el.getAttribute('data-tip-body') || '').trim();
        if (!title && !body) return;
        current = el;
        var t = ensureTip();
        var isHash = body.length >= 32 && !/\s/.test(body);
        t.innerHTML = (title ? '<b>' + escapeHtml(title) + '</b>' : '') +
            (body ? '<span' + (isHash ? ' class="is-hash"' : '') + '>' + escapeHtml(body) + '</span>' : '');
        t.classList.add('show');
        place(e.clientX, e.clientY);
    }

    function onMove(e) {
        if (!current || !tip || !tip.classList.contains('show')) return;
        if (current.contains(e.target)) place(e.clientX, e.clientY);
    }

    function onOut(e) {
        if (!current) return;
        var to = e.relatedTarget;
        if (to && current.contains(to)) return;
        hide();
    }

    function initTooltip() {
        if (inited) return;
        inited = true;
        ensureTip();
        document.addEventListener('mouseover', onOver);
        document.addEventListener('mousemove', onMove, { passive: true });
        document.addEventListener('mouseout', onOut);
        document.addEventListener('scroll', hide, true);
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    }

    // Outside-click close: the press must start on the overlay and the click
    // must finish on it too. Selecting text inside the dialog and releasing
    // outside leaves both targets different, so the popup stays open.
    function bindOverlayDismiss(overlay, dismiss) {
        if (!overlay || typeof dismiss !== 'function') return;
        var downOnOverlay = false;
        overlay.addEventListener('pointerdown', function (e) {
            downOnOverlay = e.target === overlay;
        });
        // Keyboard-driven clicks (detail === 0) don't fire pointerdown first;
        // treat them as a deliberate outside click only when they target the overlay.
        overlay.addEventListener('click', function (e) {
            if (e.target !== overlay) { downOnOverlay = false; return; }
            var startedOutside = downOnOverlay || e.detail === 0;
            downOnOverlay = false;
            if (startedOutside) dismiss();
        });
        overlay.addEventListener('pointercancel', function () { downOnOverlay = false; });
        window.addEventListener('blur', function () { downOnOverlay = false; });
    }

    window.SheldonUI = {
        tooltip: { init: initTooltip, hide: hide },
        bindOverlayDismiss: bindOverlayDismiss
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initTooltip);
    } else {
        initTooltip();
    }
})();
