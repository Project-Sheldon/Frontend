// Home hero scene controller – Gilded Aurora (renderer in aurora-core.js).
// The scene lives in a module worker on an OffscreenCanvas, so WebGL context
// setup and shader compilation (a few hundred ms on first load) stay off the
// main thread while scroll and input keep running at display rate. Browsers
// without OffscreenCanvas (or with WebGL only on the main thread) fall back to
// the same renderer running on the main thread.
import { createAurora } from './aurora-core.js';

(function () {
    const canvas = document.getElementById('particle-canvas');
    if (!canvas) return;

    let target = canvas;
    let api = null;
    let io = null;
    let onScreen = true;

    // Pointer coordinates are resolved against a cached box. Re-reading
    // getBoundingClientRect on every pointermove forced a layout check per event
    // even while scrolling; scroll/resize only mark the box dirty.
    let rectLeft = 0, rectTop = 0, rectW = 1, rectH = 1, rectDirty = true;

    function readRect() {
        const rect = target.getBoundingClientRect();
        rectLeft = rect.left;
        rectTop = rect.top;
        rectW = Math.max(1, rect.width);
        rectH = Math.max(1, rect.height);
        rectDirty = false;
        return rect;
    }

    function viewSize() {
        const rect = readRect();
        return {
            width: Math.max(1, rect.width || window.innerWidth),
            height: Math.max(1, rect.height || window.innerHeight)
        };
    }

    function runningNow() {
        return onScreen && !document.hidden;
    }

    function pointerCoords(e) {
        if (!onScreen) return null;
        if (rectDirty) readRect();
        const x = (e.clientX - rectLeft) / rectW;
        const y = (e.clientY - rectTop) / rectH;
        return { x, y, inside: x >= 0 && y >= 0 && x <= 1 && y <= 1 };
    }

    const noopApi = {
        resize() {}, pointer() {}, outside() {}, down() {}, running() {}, ready() {}
    };

    function makeMainApi(el) {
        const aurora = createAurora(
            el,
            (cb) => requestAnimationFrame(cb),
            (id) => cancelAnimationFrame(id),
            { onUnavailable: () => el.classList.add('is-static') }
        );
        if (!aurora.init()) {
            el.classList.add('is-static');
            return null;
        }
        const size = viewSize();
        aurora.resize(size.width, size.height, window.devicePixelRatio || 1);
        aurora.setReady(document.readyState === 'complete');
        aurora.setRunning(runningNow());
        return {
            resize(w, h, dpr) { aurora.resize(w, h, dpr); },
            pointer(x, y, inside) { aurora.setPointer(x, y, inside); },
            outside() { aurora.setOutside(); },
            down(value) { aurora.setDown(value); },
            running(value) { aurora.setRunning(value); },
            ready() { aurora.setReady(true); }
        };
    }

    function makeWorkerApi(el) {
        if (typeof Worker !== 'function' ||
            typeof OffscreenCanvas !== 'function' ||
            typeof el.transferControlToOffscreen !== 'function') {
            return null;
        }
        let worker;
        try {
            worker = new Worker(new URL('./hero-worker.js', import.meta.url), { type: 'module' });
        } catch (e) {
            return null;
        }
        let offscreen;
        try {
            offscreen = el.transferControlToOffscreen();
        } catch (e) {
            try { worker.terminate(); } catch (_) {}
            return null;
        }

        let failed = false;
        function fallBack() {
            if (failed) return;
            failed = true;
            try { worker.terminate(); } catch (e) {}
            // Once a canvas is transferred its context belongs to the worker; a
            // fresh element takes its place for the main-thread renderer.
            const fresh = el.cloneNode(false);
            el.replaceWith(fresh);
            target = fresh;
            rectDirty = true;
            if (io) io.observe(fresh);
            const mainApi = makeMainApi(fresh);
            api = mainApi || noopApi;
            if (mainApi) mainApi.running(runningNow());
        }
        worker.onerror = fallBack;
        worker.onmessage = (event) => {
            const msg = event.data || {};
            if (msg.type === 'unavailable') fallBack();
        };

        const size = viewSize();
        worker.postMessage({
            type: 'init',
            canvas: offscreen,
            width: size.width,
            height: size.height,
            dpr: window.devicePixelRatio || 1,
            ready: document.readyState === 'complete',
            running: runningNow()
        }, [offscreen]);

        return {
            resize(w, h, dpr) { worker.postMessage({ type: 'resize', width: w, height: h, dpr }); },
            pointer(x, y, inside) { worker.postMessage({ type: 'pointer', x, y, inside }); },
            outside() { worker.postMessage({ type: 'outside' }); },
            down(value) { worker.postMessage({ type: 'down', down: value }); },
            running(value) { worker.postMessage({ type: 'running', running: value }); },
            ready() { worker.postMessage({ type: 'ready' }); }
        };
    }

    function wireEvents() {
        window.addEventListener('pointermove', (e) => {
            const p = pointerCoords(e);
            if (!p) return;
            api.pointer(p.x, p.y, p.inside);
        }, { passive: true });
        window.addEventListener('pointerdown', (e) => {
            const p = pointerCoords(e);
            if (!p) { api.down(false); return; }
            api.pointer(p.x, p.y, p.inside);
            api.down(p.inside);
        }, { passive: true });
        window.addEventListener('pointerup', () => { api.down(false); }, { passive: true });
        window.addEventListener('pointercancel', () => { api.down(false); api.outside(); }, { passive: true });
        window.addEventListener('blur', () => { api.down(false); api.outside(); });
        window.addEventListener('resize', () => {
            const size = viewSize();
            api.resize(size.width, size.height, window.devicePixelRatio || 1);
        }, { passive: true });
        window.addEventListener('scroll', () => { rectDirty = true; }, { passive: true });
        if (document.readyState === 'complete') api.ready();
        else window.addEventListener('load', () => { api.ready(); }, { once: true });

        document.addEventListener('visibilitychange', () => {
            api.running(runningNow());
        });

        if ('IntersectionObserver' in window) {
            io = new IntersectionObserver((entries) => {
                const entry = entries[entries.length - 1];
                onScreen = entry ? entry.isIntersecting : true;
                api.running(runningNow());
            }, { threshold: 0.02 });
            io.observe(target);
        }
    }

    api = makeWorkerApi(canvas) || makeMainApi(canvas) || noopApi;
    wireEvents();
})();
