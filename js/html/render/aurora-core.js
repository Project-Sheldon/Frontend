// Gilded Aurora hero scene – shared WebGL2 renderer.
// Runs inside the hero worker (hero-worker.js) so context creation and shader
// compilation stay off the main thread, and on the main thread as the fallback
// where OffscreenCanvas is unavailable.
// Two-octave noise carries the curtain shapes and one octave carries their rays,
// DPR and total pixels are capped, the loop pauses when the hero is offscreen or
// the tab is hidden, and slow frames step the render resolution down fast.

export const VERT_SRC = `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG_SRC = `#version 300 es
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
const IDLE_MS = 1000 / 30;       // the drift is slow; 30fps reads the same when idle
const ACTIVE_MS = 1000 / 60;     // pointer and press response draw every frame for 0.9s
const QUALITY_START = 0.85;      // start under budget so weak GPUs have headroom
const QUALITY_MIN = 0.45;
const QUALITY_STEP = 0.8;

export function createAurora(canvas, requestFrame, cancelFrame, hooks = {}) {
    let gl = null;
    let uni = null;
    let contextLost = false;
    let quality = QUALITY_START;
    let cssW = 1, cssH = 1, dpr = 1, bufW = 0, bufH = 0;

    let raf = 0;
    let lastDraw = 0;
    let time = TIME_START;
    let running = false;
    let ready = false;

    let draws = 0, slowDraws = 0, slowClock = 0;
    let settledAt = 0, firstDrawAt = 0;
    let activeFrames = 0;           // frames left at full rate after pointer input

    function wake() {
        activeFrames = 54;          // ~0.9s at 60fps
    }

    // uMouse / aim live in 0..1 with y pointing up (shader space), like the design.
    const mouse = [0.5, 0.5];
    const aim = [0.5, 0.5];
    let pointerInside = false, down = false, press = 0;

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

    function sizeBuffer() {
        if (!gl) return;
        const budget = Math.sqrt(PIXEL_BUDGET / (cssW * cssH));
        const scale = Math.max(0.55, Math.min(dpr, DPR_CAP, budget)) * quality;
        const w = Math.max(2, Math.round(cssW * scale));
        const h = Math.max(2, Math.round(cssH * scale));
        if (w !== bufW || h !== bufH) {
            bufW = w;
            bufH = h;
            canvas.width = w;
            canvas.height = h;
        }
    }

    function frame(now) {
        raf = 0;
        if (!gl || contextLost || !running) return;
        raf = requestFrame(frame);

        // Hold ~30fps while the scene drifts on its own, and draw every rAF tick
        // for a short window after pointer input so the lift and press follow the
        // cursor at display rate instead of stepping at 30fps.
        const frameMs = activeFrames > 0 ? ACTIVE_MS : IDLE_MS;
        const first = !lastDraw;
        const since = first ? frameMs : now - lastDraw;
        if (!first && since < frameMs - 2) return;
        lastDraw = now;
        if (first) firstDrawAt = now;
        const dt = Math.min(0.05, Math.max(0.001, since / 1000));

        // With the pointer away, the light drifts slowly around the hero.
        if (!pointerInside) {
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
                if (ready) settledAt = now + 1250;
                else if (now - firstDrawAt > 8000) settledAt = now;
            } else if (now >= settledAt) {
                draws++;
                if (since > frameMs + 8) slowDraws++;
                slowClock += since;
                if (slowClock >= 1.0 && draws >= 12) {
                    if (slowDraws / draws > 0.35 && quality > QUALITY_MIN + 0.001) {
                        quality = Math.max(QUALITY_MIN, quality * QUALITY_STEP);
                        sizeBuffer();
                    }
                    draws = 0; slowDraws = 0; slowClock = 0;
                }
            }
        }

        draw();
        if (activeFrames > 0) activeFrames--;
    }

    function start() {
        if (!gl || contextLost || !running || raf) return;
        lastDraw = 0;
        draws = 0; slowDraws = 0; slowClock = 0;
        raf = requestFrame(frame);
    }

    function stop() {
        if (raf) cancelFrame(raf);
        raf = 0;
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
            sizeBuffer();
            if (running) start();
        } else if (typeof hooks.onUnavailable === 'function') {
            hooks.onUnavailable();
        }
    });

    return {
        init() {
            return initGL();
        },
        resize(width, height, devicePixelRatio) {
            cssW = Math.max(1, width || 1);
            cssH = Math.max(1, height || 1);
            dpr = devicePixelRatio || 1;
            sizeBuffer();
        },
        setPointer(x, y, isInside) {
            const inView = !!isInside && x >= 0 && y >= 0 && x <= 1 && y <= 1;
            pointerInside = inView;
            if (inView) {
                aim[0] = x;
                aim[1] = 1 - y;
            }
            wake();
        },
        setOutside() {
            pointerInside = false;
            wake();
        },
        setDown(value) {
            down = !!value;
            wake();
        },
        setRunning(value) {
            value = !!value;
            if (value === running) return;
            running = value;
            if (running) start(); else stop();
        },
        setReady(value) {
            ready = !!value;
        }
    };
}
