// Home hero animated background – Gilded Aurora.
// A WebGL2 fullscreen shader: slow gold and slate curtains over a faint starfield.
// The pointer lifts the curtain nearest to it; when the pointer is away the light
// drifts on its own. Kept cheap: two-octave noise carries the curtain shapes and
// one octave carries their rays, DPR and total pixels are capped, drawing is held
// to ~30fps (the drift is slow, so half the frames would look the same), the loop
// pauses when the hero is offscreen or the tab is hidden, prefers-reduced-motion
// draws one still frame, and slow frames step the render resolution down fast. If
// WebGL2 is unavailable the canvas falls back to a static CSS gradient (.is-static).
(function () {
    const canvas = document.getElementById('particle-canvas');
    if (!canvas) return;

    const VERT_SRC = `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

    const FRAG_SRC = `#version 300 es
precision highp float;
out vec4 outColor;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform float uPress;
uniform vec3 uGold;
uniform vec3 uHi;
uniform vec3 uCool;
uniform vec3 uGround;
uniform float uWave;
uniform float uGlow;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// Two octaves of the old four: the weights keep the original sum (0.9375) and
// 2:1 falloff, so the curtain silhouette and brightness stay put while the
// octaves that fell below a pixel at the capped render size are dropped.
float fbm(vec2 p) {
    mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
    return 0.625 * noise(p) + 0.3125 * noise(r * p * 2.02);
}

float curtain(vec2 p, float t, float seed) {
    float base = fbm(vec2(p.x * 1.25 + seed * 3.0, t * 0.35 + seed)) * 1.05 - 0.28;
    float y = p.y - base;
    float band = smoothstep(0.0, 0.14, y) * exp(-y * 2.1);
    // One octave for the rays, scaled to the old four-octave mean (0.70) and spread.
    float rays = 0.53 + 0.34 * noise(vec2(p.x * 7.5 + seed * 9.0 + y * 2.6, t * 0.6 + seed));
    return band * rays;
}

void main() {
    vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
    vec2 m = (uMouse - 0.5) * uResolution / uResolution.y;
    float t = uTime * 0.16 * uWave;

    // pointer lifts the curtains nearest to it
    float lift = exp(-length((p - m) * vec2(0.55, 1.5)) * 2.0) * (0.8 + 0.3 * uPress) * uGlow;
    vec2 ph = p + vec2(0.0, 0.075 * lift);

    float c1 = curtain(ph * 1.05 + vec2(0.0, -0.05), t, 1.7);
    float c2 = curtain(ph * 1.45 + vec2(0.0, -0.18), t * 0.8 + 4.0, 4.2);
    float c3 = curtain(ph * 0.85 + vec2(0.0, 0.04), t * 0.6 + 9.0, 8.9);

    vec2 sg = p * 46.0;
    vec2 si = floor(sg);
    float sh = hash(si);
    float star = smoothstep(0.986, 1.0, sh) * smoothstep(0.42, 0.0, length(fract(sg) - 0.5)) * (0.55 + 0.45 * sin(uTime * 1.3 + sh * 40.0));

    // One noise octave for the ground haze; the other three octaves were invisible on #07080C.
    vec3 col = uGround * (0.75 + 0.4 * noise(p * 1.5 + t * 0.1));
    col += uGold * c1 * (0.9 + 0.55 * lift);
    col += uHi * pow(c1, 2.6) * 0.5;
    col += uGold * c2 * 0.55;
    col += uCool * c3 * 0.55;
    col += uHi * lift * 0.1;
    col += vec3(0.82, 0.8, 0.74) * star * 0.5;

    col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.018;
    outColor = vec4(1.0 - exp(-col * 1.45), 1.0);
}`;

    // #C7B18F gold, #F5E2BE bright, #3B5B8C cool, #07080C ground.
    const U_GOLD = [0.7804, 0.6941, 0.5608];
    const U_HI = [0.9608, 0.8863, 0.7451];
    const U_COOL = [0.2314, 0.3569, 0.5490];
    const U_GROUND = [0.0275, 0.0314, 0.0471];

    const TIME_START = 12;
    const DPR_CAP = 1.25;
    const PIXEL_BUDGET = 1.25e6;
    const FRAME_MS = 1000 / 30;      // the scene drifts slowly; 30fps reads the same
    const QUALITY_START = 0.85;      // start under budget so weak GPUs have headroom
    const QUALITY_MIN = 0.45;
    const QUALITY_STEP = 0.8;

    const reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let reduceMotion = !!(reduceQuery && reduceQuery.matches);

    let gl = null;
    let uni = null;
    let contextLost = false;
    let quality = QUALITY_START;
    let cssW = 1, cssH = 1, bufW = 0, bufH = 0;

    let raf = 0;
    let lastDraw = 0;
    let time = TIME_START;
    let onScreen = true;

    let draws = 0, slowDraws = 0, slowClock = 0;
    let settledAt = 0, firstDrawAt = 0;

    // uMouse / aim live in 0..1 with y pointing up (shader space), like the design.
    const mouse = [0.5, 0.5];
    const aim = [0.5, 0.5];
    let inside = false, down = false, press = 0;

    function compile(type, src) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            const log = gl.getShaderInfoLog(shader);
            gl.deleteShader(shader);
            throw new Error(log || 'shader compile failed');
        }
        return shader;
    }

    function initGL() {
        if (!gl) {
            try {
                gl = canvas.getContext('webgl2', {
                    alpha: false,
                    antialias: false,
                    depth: false,
                    stencil: false,
                    // The scene is light now; stay on the integrated GPU so laptops
                    // don't wake the discrete one just for a hero background.
                    powerPreference: 'low-power'
                });
            } catch (e) {
                gl = null;
            }
        }
        if (!gl) return false;
        try {
            const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
            const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
            const program = gl.createProgram();
            gl.attachShader(program, vs);
            gl.attachShader(program, fs);
            gl.linkProgram(program);
            gl.deleteShader(vs);
            gl.deleteShader(fs);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
                throw new Error(gl.getProgramInfoLog(program) || 'shader link failed');
            }
            gl.useProgram(program);
            uni = {};
            const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
            for (let i = 0; i < count; i++) {
                const info = gl.getActiveUniform(program, i);
                uni[info.name] = gl.getUniformLocation(program, info.name);
            }
            const vao = gl.createVertexArray();
            gl.bindVertexArray(vao);
            return true;
        } catch (err) {
            console.warn('[sheldon] hero aurora unavailable:', err && err.message ? err.message : err);
            gl = null;
            return false;
        }
    }

    function draw() {
        if (!gl || !uni || contextLost) return;
        gl.viewport(0, 0, bufW, bufH);
        gl.uniform1f(uni.uTime, time);
        gl.uniform2f(uni.uResolution, bufW, bufH);
        gl.uniform2f(uni.uMouse, mouse[0], mouse[1]);
        gl.uniform1f(uni.uPress, press);
        gl.uniform3fv(uni.uGold, U_GOLD);
        gl.uniform3fv(uni.uHi, U_HI);
        gl.uniform3fv(uni.uCool, U_COOL);
        gl.uniform3fv(uni.uGround, U_GROUND);
        gl.uniform1f(uni.uWave, 1);
        gl.uniform1f(uni.uGlow, 0.9);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // One representative frame for prefers-reduced-motion (and whenever the
    // static still needs repainting after a resize).
    function drawStill() {
        if (!gl || contextLost) return;
        const prevTime = time, mx = mouse[0], my = mouse[1], prevPress = press;
        time = TIME_START;
        mouse[0] = 0.5; mouse[1] = 0.5; press = 0;
        draw();
        time = prevTime; mouse[0] = mx; mouse[1] = my; press = prevPress;
    }

    function resize() {
        const rect = canvas.getBoundingClientRect();
        cssW = Math.max(1, rect.width || window.innerWidth);
        cssH = Math.max(1, rect.height || window.innerHeight);
        const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
        const budget = Math.sqrt(PIXEL_BUDGET / (cssW * cssH));
        const scale = Math.max(0.55, Math.min(dpr, budget)) * quality;
        const w = Math.max(2, Math.round(cssW * scale));
        const h = Math.max(2, Math.round(cssH * scale));
        if (!gl) return;
        if (w !== bufW || h !== bufH) {
            bufW = w;
            bufH = h;
            canvas.width = w;
            canvas.height = h;
        }
        if (reduceMotion) drawStill();
    }

    function frame(now) {
        raf = 0;
        if (!gl || contextLost || reduceMotion || document.hidden || !onScreen) return;
        raf = requestAnimationFrame(frame);

        // Hold ~30fps: rAF still ticks at the display rate, but a frame is only
        // drawn once the next 30fps slot comes round (every 2nd tick on 60Hz).
        const first = !lastDraw;
        const since = first ? FRAME_MS : now - lastDraw;
        if (!first && since < FRAME_MS - 2) return;
        lastDraw = now;
        if (first) firstDrawAt = now;
        const dt = Math.min(0.05, Math.max(0.001, since / 1000));

        // With the pointer away, the light drifts slowly around the hero.
        if (!inside) {
            aim[0] = 0.5 + 0.3 * Math.sin(time * 0.37);
            aim[1] = 0.5 + 0.24 * Math.sin(time * 0.53 + 1.1);
            down = false;
        }
        const k = 1 - Math.pow(0.86, dt * 60);
        mouse[0] += (aim[0] - mouse[0]) * k;
        mouse[1] += (aim[1] - mouse[1]) * k;
        press += ((down ? 1 : 0) - press) * k;

        time += dt;

        // Adaptive quality: a draw that lands well past its 33ms slot (a missed
        // vsync at 30fps) means the GPU is behind. Step the resolution down fast
        // when most draws miss: 0.85 -> 0.68 -> 0.54 -> 0.45 of the base scale.
        // Wait until the page has loaded (plus a short grace) before judging, so
        // script and font startup jank can't downgrade a GPU that is fast enough;
        // if load is stuck on a slow third party, start judging after 8s anyway.
        if (!first) {
            if (!settledAt) {
                if (document.readyState === 'complete') settledAt = now + 1250;
                else if (now - firstDrawAt > 8000) settledAt = now;
            } else if (now >= settledAt) {
                draws++;
                if (since > FRAME_MS + 8) slowDraws++;
                slowClock += since;
                if (slowClock >= 1.0 && draws >= 12) {
                    if (slowDraws / draws > 0.35 && quality > QUALITY_MIN + 0.001) {
                        quality = Math.max(QUALITY_MIN, quality * QUALITY_STEP);
                        resize();
                    }
                    draws = 0; slowDraws = 0; slowClock = 0;
                }
            }
        }

        draw();
    }

    function start() {
        if (!gl || contextLost || reduceMotion || document.hidden || !onScreen || raf) return;
        lastDraw = 0;
        draws = 0; slowDraws = 0; slowClock = 0;
        raf = requestAnimationFrame(frame);
    }

    function stop() {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
    }

    function onPointerMove(e) {
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / Math.max(1, rect.width);
        const y = (e.clientY - rect.top) / Math.max(1, rect.height);
        inside = x >= 0 && y >= 0 && x <= 1 && y <= 1;
        if (inside) {
            aim[0] = x;
            aim[1] = 1 - y;
        }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', (e) => {
        onPointerMove(e);
        down = inside;
    }, { passive: true });
    window.addEventListener('pointerup', () => { down = false; }, { passive: true });
    window.addEventListener('pointercancel', () => { down = false; inside = false; }, { passive: true });
    window.addEventListener('blur', () => { down = false; inside = false; });
    window.addEventListener('resize', resize, { passive: true });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stop(); else start();
    });

    if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => {
            const entry = entries[entries.length - 1];
            onScreen = entry ? entry.isIntersecting : true;
            if (onScreen) {
                if (reduceMotion) resize(); else start();
            } else stop();
        }, { threshold: 0.02 }).observe(canvas);
    }

    function onReduceChange() {
        reduceMotion = !!(reduceQuery && reduceQuery.matches);
        stop();
        if (reduceMotion) drawStill(); else start();
    }
    if (reduceQuery) {
        if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onReduceChange);
        else if (reduceQuery.addListener) reduceQuery.addListener(onReduceChange);
    }

    canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        contextLost = true;
        stop();
    });
    canvas.addEventListener('webglcontextrestored', () => {
        contextLost = false;
        if (initGL()) {
            bufW = 0; bufH = 0;
            resize();
            if (reduceMotion) drawStill(); else start();
        } else {
            canvas.classList.add('is-static');
        }
    });

    if (!initGL()) {
        canvas.classList.add('is-static');
        return;
    }
    resize();
    start();
})();
