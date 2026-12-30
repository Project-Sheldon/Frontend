// Hero aurora worker – owns the OffscreenCanvas transferred by canvas.js so
// WebGL context setup, shader compilation and the draw loop never touch the
// page's main thread.
import { createAurora } from './aurora-core.js';

let aurora = null;

self.onmessage = (event) => {
    const msg = event.data || {};
    if (msg.type === 'init') {
        aurora = createAurora(
            msg.canvas,
            (cb) => self.requestAnimationFrame(cb),
            (id) => self.cancelAnimationFrame(id),
            { onUnavailable: () => self.postMessage({ type: 'unavailable' }) }
        );
        if (!aurora.init()) {
            aurora = null;
            self.postMessage({ type: 'unavailable' });
            return;
        }
        aurora.resize(msg.width, msg.height, msg.dpr);
        aurora.setReady(!!msg.ready);
        if (msg.running) aurora.setRunning(true);
        self.postMessage({ type: 'ready' });
        return;
    }
    if (!aurora) return;
    switch (msg.type) {
        case 'resize':
            aurora.resize(msg.width, msg.height, msg.dpr);
            break;
        case 'pointer':
            aurora.setPointer(msg.x, msg.y, msg.inside);
            break;
        case 'outside':
            aurora.setOutside();
            break;
        case 'down':
            aurora.setDown(msg.down);
            break;
        case 'running':
            aurora.setRunning(msg.running);
            break;
        case 'ready':
            aurora.setReady(true);
            break;
    }
};
