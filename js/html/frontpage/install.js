import Api from '../../util/backend.js';
import { extractArchive, buildDeliverable, saveBlob } from '../../util/installer.js';

// Translate JS-rendered modal text. Falls back to the English literal while
// the language bundle is missing or a key is not defined yet, so a raw
// home.* key never reaches the page.
function T(key, fallback, vars) {
    try { return window.SheldonLang && SheldonLang.tf ? SheldonLang.tf(key, vars, fallback) : fallback; }
    catch (e) { return fallback; }
}

// Flat download popup: one quiet card – a live three-step rail (Sign in,
// Download, Run), title, progress and clear recovery actions. The rail mirrors
// the real stage instead of explaining it: labels only, no descriptions or boxes.
// No close glyph: Escape or a backdrop click dismisses it. No platform logos
// and no mono labels: product UI type only (Inter / Space Grotesk).
const MODAL_CSS = `
#install-modal {
    position: fixed; inset: 0; z-index: 9999;
    background: rgba(4,4,5,.72);
    backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    display: none; align-items: center; justify-content: center; padding: 18px;
    font-family: 'Inter', system-ui, -apple-system, sans-serif; box-sizing: border-box;
}
#install-modal *, #install-modal *::before, #install-modal *::after { box-sizing: border-box; }
#install-modal.show { display: flex; }
#install-modal .modal-box {
    width: min(500px, 100%); max-height: calc(100vh - 36px); overflow-y: auto;
    background: #101010; border: 1px solid rgba(255,255,255,.09);
    border-radius: 20px; padding: 24px 26px 22px;
    box-shadow: 0 30px 80px rgba(0,0,0,.55);
    color: #f4f2ee; text-align: left;
    animation: imIn .28s cubic-bezier(.22,1,.36,1) both;
}
@keyframes imIn { from { opacity: 0; transform: translateY(10px); } }
#install-modal .im-rail { display: flex; align-items: center; gap: 9px; }
#install-modal .im-st { display: inline-flex; align-items: center; gap: 7px; flex: none; }
#install-modal .im-dot {
    width: 22px; height: 22px; border-radius: 999px; box-sizing: border-box;
    display: inline-flex; align-items: center; justify-content: center;
    font-family: 'Inter', system-ui, sans-serif; font-size: 10.5px; font-weight: 700; line-height: 1;
}
#install-modal .im-st.on .im-dot { background: #c7b18f; color: #0d0b08; }
#install-modal .im-st.done .im-dot { background: rgba(199,177,143,.16); border: 1px solid rgba(199,177,143,.45); color: #c7b18f; }
#install-modal .im-st.off .im-dot { border: 1px solid rgba(255,255,255,.18); color: #8a8276; }
#install-modal .im-st-label { font-size: 12px; font-weight: 600; letter-spacing: -.005em; color: #8a8276; }
#install-modal .im-st.on .im-st-label, #install-modal .im-st.done .im-st-label { color: #f4f2ee; }
#install-modal .im-link { flex: 1; height: 1px; background: rgba(255,255,255,.1); }
#install-modal .im-link.done { background: rgba(199,177,143,.4); }
#install-modal .im-head { display: flex; flex-direction: column; align-items: flex-start; margin-top: 18px; }
#install-modal .modal-title {
    font-family: 'Space Grotesk', 'Inter', system-ui, sans-serif; font-size: 23px; font-weight: 600;
    letter-spacing: -.025em; line-height: 1.15; color: #f7f6f3; margin: 0;
}
#install-modal .modal-sub { font-size: 12.5px; line-height: 1.5; color: #938c81; margin-top: 6px; }
#install-modal .loader {
    border: 2px solid rgba(255,255,255,.08); border-top-color: #c7b18f;
    border-radius: 50%; width: 26px; height: 26px;
    animation: modalSpin .8s linear infinite; margin: 20px auto 4px; display: none;
}
@keyframes modalSpin { to { transform: rotate(360deg); } }
#install-modal #im-progress-wrap {
    display: none; margin-top: 20px; border-radius: 14px; background: #141414;
    border: 1px solid rgba(255,255,255,.07); padding: 14px 15px;
}
#install-modal .im-prog-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 10px; }
#install-modal #im-progress-label { font-size: 12px; color: #d8d2c8; font-weight: 500; }
#install-modal .im-pct {
    font-family: 'Space Grotesk', 'Inter', system-ui, sans-serif; font-size: 12.5px; font-weight: 600;
    letter-spacing: -.01em; font-variant-numeric: tabular-nums; color: #c7b18f;
}
#install-modal .im-track { height: 6px; border-radius: 999px; background: #202020; overflow: hidden; }
#install-modal #im-progress-bar {
    height: 100%; width: 0%; border-radius: 999px;
    background: #c7b18f; transition: width .2s ease;
}
#install-modal #im-actions, #install-modal #im-error-actions {
    display: none; gap: 10px; align-items: center; margin-top: 18px;
}
#install-modal .im-btn {
    flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 9px;
    height: 46px; padding: 0 16px; border-radius: 999px; cursor: pointer;
    font-family: inherit; font-size: 12.5px; font-weight: 600;
    border: 1px solid rgba(255,255,255,.16); background: transparent; color: #e7e3dc;
    transition: transform .2s ease, background .2s ease, border-color .2s ease;
}
#install-modal .im-btn:hover { background: rgba(255,255,255,.06); border-color: rgba(255,255,255,.26); transform: translateY(-1px); }
#install-modal .im-btn.primary {
    border: 0; font-size: 13px; font-weight: 700; color: #0a0a0a;
    background: #f5f5f5;
}
#install-modal .im-btn.primary:hover { background: #fff; }
#install-modal .error-msg {
    display: none; margin-top: 18px; padding: 13px 14px; border-radius: 12px;
    background: rgba(248,113,113,.07); border: 1px solid rgba(248,113,113,.22);
    color: #f2b1a7; font-size: 12.5px; line-height: 1.5; font-weight: 500;
}
#install-modal .im-foot { margin: 16px 0 0; text-align: center; font-size: 11px; color: #7d7467; line-height: 1.5; }
@media (max-width: 520px) {
    #install-modal .modal-box { padding: 22px 18px 18px; border-radius: 18px; }
    #install-modal .modal-title { font-size: 20px; }
    #install-modal #im-actions, #install-modal #im-error-actions { flex-direction: column; align-items: stretch; }
    /* In a column flex the buttons' flex:1 would collapse them to content height. */
    #install-modal #im-actions .im-btn, #install-modal #im-error-actions .im-btn { flex: none; width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
    #install-modal .modal-box { animation: none; }
    #install-modal .loader { animation: none; }
    #install-modal #im-progress-bar, #install-modal .im-btn { transition: none; }
}
`;

const MODAL_HTML = `
<div id="install-modal">
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="im-title">
        <div class="im-rail" aria-hidden="true">
            <span class="im-st done"><span class="im-dot">1</span><span class="im-st-label">Sign in</span></span>
            <span class="im-link"></span>
            <span class="im-st on"><span class="im-dot">2</span><span class="im-st-label">Download</span></span>
            <span class="im-link"></span>
            <span class="im-st off"><span class="im-dot">3</span><span class="im-st-label">Run</span></span>
        </div>
        <div class="im-head">
            <div class="modal-title" id="im-title">Preparing your download</div>
            <div class="modal-sub" id="im-sub">Starting a secure transfer…</div>
        </div>
        <div id="im-loader" class="loader"></div>
        <div id="im-progress-wrap">
            <div class="im-prog-head"><span id="im-progress-label">Preparing your download</span><span class="im-pct" id="im-pct">0%</span></div>
            <div class="im-track"><div id="im-progress-bar"></div></div>
        </div>
        <div id="im-error" class="error-msg" role="alert"></div>
        <div id="im-actions">
            <button type="button" class="im-btn primary" id="im-save-again"><span data-i18n="home.install.saveAgain">Save file again</span></button>
            <button type="button" class="im-btn" id="im-close-modal" data-i18n="home.install.close">Close</button>
        </div>
        <div id="im-error-actions">
            <button type="button" class="im-btn primary" id="im-fallback"><span data-i18n="home.install.fallback">Get the .7z archive</span></button>
            <button type="button" class="im-btn" id="im-close-error" data-i18n="home.install.close">Close</button>
        </div>
        <p class="im-foot" id="im-foot">Saved to your device – if it didn't start, tap Save file. Help is one ticket away in Discord.</p>
    </div>
</div>
`;

let _inited = false;
let _lastDeliverable = null;
let _installing = false;
// Dismissing the popup mid-flight abandons the current run: its fetch is
// aborted and a run token makes sure late progress, errors or completion can
// neither reopen the modal nor clobber a fresh attempt.
let _dismissed = false;
let _dlAbort = null;
let _runId = 0;

let imModal, imLoader, imRail, imTitle, imSub, imProgressWrap, imProgressBar,
    imProgressLabel, imPct, imActions, imError, imErrorActions, imFoot;

const STEP_CHECK = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.6 4.6L19 7.4"/></svg>';
const STEP_LABELS = [
    ['home.install.step.signin', 'Sign in'],
    ['home.install.step.download', 'Download'],
    ['home.install.step.run', 'Run']
];

// Sign in is always complete here (the popup only opens for a signed-in
// session). The rail reflects the stage after that: Download active while
// fetching or retrying, then Download done + Run active once the file is saved.
function imRenderStepper(kind) {
    if (!imRail) return;
    const states = kind === 'done' ? ['done', 'done', 'on'] : ['done', 'on', 'off'];
    const steps = imRail.querySelectorAll('.im-st');
    steps.forEach((st, i) => {
        const status = states[i] || 'off';
        st.className = 'im-st ' + status;
        const dot = st.querySelector('.im-dot');
        if (dot) dot.innerHTML = status === 'done' ? STEP_CHECK : String(i + 1);
        const label = st.querySelector('.im-st-label');
        if (label) label.textContent = T(STEP_LABELS[i][0], STEP_LABELS[i][1]);
    });
    imRail.querySelectorAll('.im-link').forEach((ln, i) => {
        ln.classList.toggle('done', states[i] === 'done');
    });
}

function ensureModal() {
    if (_inited) return;

    const style = document.createElement('style');
    style.id = 'install-modal-styles';
    style.textContent = MODAL_CSS;
    document.head.appendChild(style);

    const holder = document.createElement('div');
    holder.innerHTML = MODAL_HTML.trim();
    document.body.appendChild(holder.firstElementChild);
    // The template just entered the DOM after language.js applied strings on load.
    try { if (window.SheldonLang && typeof SheldonLang.applyStrings === 'function') SheldonLang.applyStrings(); } catch (e) {}

    imModal = document.getElementById('install-modal');
    imRail = imModal.querySelector('.im-rail');
    imLoader = document.getElementById('im-loader');
    imTitle = document.getElementById('im-title');
    imSub = document.getElementById('im-sub');
    imProgressWrap = document.getElementById('im-progress-wrap');
    imProgressBar = document.getElementById('im-progress-bar');
    imProgressLabel = document.getElementById('im-progress-label');
    imPct = document.getElementById('im-pct');
    imActions = document.getElementById('im-actions');
    imError = document.getElementById('im-error');
    imErrorActions = document.getElementById('im-error-actions');
    imFoot = document.getElementById('im-foot');

    const imSaveAgain = document.getElementById('im-save-again');
    const imClose = document.getElementById('im-close-modal');
    const imFallback = document.getElementById('im-fallback');
    const imCloseError = document.getElementById('im-close-error');

    const closeModal = () => {
        _dismissed = true;
        _runId++;
        _installing = false;
        try { if (_dlAbort) _dlAbort.abort(); } catch (e) {}
        _dlAbort = null;
        imModal.classList.remove('show');
    };
    imClose?.addEventListener('click', closeModal);
    imCloseError?.addEventListener('click', closeModal);
    imModal.addEventListener('click', (e) => { if (e.target === imModal) closeModal(); });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && imModal.classList.contains('show')) closeModal();
    });

    imSaveAgain?.addEventListener('click', () => {
        if (_lastDeliverable) saveBlob(_lastDeliverable.blob, _lastDeliverable.name);
    });

    // Last resort: hand over the raw .7z link so the user is never stuck.
    imFallback?.addEventListener('click', async () => {
        try
        {
            const token = window.DiscordAuth?.GetSessionToken?.();
            const apiUrl = await Api.GetApiUrl();
            const res = await fetch(`${apiUrl}/download/url`, {
                mode: 'cors', credentials: 'include',
                headers: token ? { Authorization: `Bearer ${token}` } : undefined
            });
            const data = await res.json().catch(() => null);
            if (data && data.ok && data.url) window.open(data.url, '_blank', 'noopener,noreferrer');
        } catch (e) {}
    });

    _inited = true;
}

// The visible state of the modal, kept so a language switch can re-render the
// dynamic texts (title, progress, buttons that show state) in place.
let imState = null;

function imErr(key, fallback) {
    const err = new Error(fallback);
    err.i18n = { key, fallback };
    return err;
}

function imClearState() {
    imLoader.style.display = 'none';
    imTitle.style.display = 'none';
    imSub.style.display = 'none';
    if (imProgressWrap) imProgressWrap.style.display = 'none';
    if (imActions) imActions.style.display = 'none';
    imError.style.display = 'none';
    if (imErrorActions) imErrorActions.style.display = 'none';
    if (imFoot) imFoot.style.display = 'none';
}

function imRenderState() {
    if (!imState || !imModal || _dismissed) return;
    imClearState();
    imModal.classList.add('show');
    imRenderStepper(imState.kind);
    imTitle.style.display = 'block';
    imSub.style.display = 'block';

    if (imState.kind === 'loading') {
        imLoader.style.display = 'block';
        imTitle.textContent = T(imState.titleKey, imState.titleFallback);
        imSub.textContent = T(imState.subKey, imState.subFallback);
        if (imFoot) { imFoot.style.display = 'block'; imFoot.textContent = T('home.install.footHold', 'Hold tight – this only takes a moment.'); }
        return;
    }

    if (imState.kind === 'progress') {
        const n = imState.pct;
        imTitle.textContent = T('home.install.preparing', 'Preparing your download');
        imSub.style.display = 'none';
        if (imProgressWrap) imProgressWrap.style.display = 'block';
        if (imProgressLabel) imProgressLabel.textContent = n >= 100 ? T('home.install.finishing', 'Finishing up') : T('home.install.downloading', 'Downloading the installer');
        if (imPct) imPct.textContent = n + '%';
        if (imProgressBar) imProgressBar.style.width = n + '%';
        if (imFoot) { imFoot.style.display = 'block'; imFoot.textContent = T('home.install.footHold', 'Hold tight – this only takes a moment.'); }
        return;
    }

    if (imState.kind === 'done') {
        imTitle.textContent = T('home.install.doneTitle', 'Installer ready');
        imSub.textContent = T('home.install.doneSub', 'Saved "{name}" to your device. If it didn\'t start, tap Save file again.', { name: imState.name });
        if (imActions) imActions.style.display = 'flex';
        if (imFoot) { imFoot.style.display = 'block'; imFoot.textContent = T('home.install.footSaved', 'Saved to your device – if it didn\'t start, tap Save file. Help is one ticket away in Discord.'); }
        return;
    }

    if (imState.kind === 'error') {
        const info = imState.err || {};
        imTitle.textContent = T('home.install.errorTitle', 'Download didn\'t finish');
        imSub.textContent = T('home.install.errorSub', 'Nothing was charged and nothing was installed. Try again or grab the archive.');
        imError.textContent = info.key ? T(info.key, info.fallback) : (info.fallback || T('home.install.errGeneric', 'Installation failed. Please try again.'));
        imError.style.display = 'block';
        if (imErrorActions) imErrorActions.style.display = 'flex';
        if (imFoot) { imFoot.style.display = 'block'; imFoot.textContent = T('home.install.footError', 'If it keeps failing, check your connection or open a ticket in Discord.'); }
    }
}

function imShowLoading(titleKey, titleFallback, subKey, subFallback) {
    imState = { kind: 'loading', titleKey, titleFallback, subKey, subFallback };
    imRenderState();
}

function imSetProgress(pct) {
    const n = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    imState = { kind: 'progress', pct: n };
    imRenderState();
}

function imShowDone(name) {
    imState = { kind: 'done', name };
    imRenderState();
}

function imShowError(err) {
    let info;
    if (err && err.i18n) info = err.i18n;
    else if (err && err.message) info = { key: '', fallback: String(err.message) };
    else info = { key: 'home.install.errGeneric', fallback: 'Installation failed. Please try again.' };
    imState = { kind: 'error', err: info };
    imRenderState();
}

window.addEventListener('sheldon:lang', () => {
    if (imState && imModal && imModal.classList.contains('show')) imRenderState();
});

async function readWithProgress(res, onPct) {
    const total = Number(res.headers.get('Content-Length')) || 0;
    if (!res.body || !total) {
        const buf = new Uint8Array(await res.arrayBuffer());
        onPct(100);
        return buf;
    }

    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        onPct(Math.min(99, Math.floor((received / total) * 100)));
    }

    const out = new Uint8Array(received);
    let pos = 0;
    for (const c of chunks) { out.set(c, pos); pos += c.length; }
    onPct(100);
    return out;
}

export async function runInstall() {
    ensureModal();
    if (_installing) return;
    _installing = true;
    const myRun = ++_runId;
    _lastDeliverable = null;
    _dismissed = false;
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    _dlAbort = ac;
    const stale = () => myRun !== _runId || _dismissed;

    imShowLoading('home.install.preparing', 'Preparing your download', 'home.install.starting', 'Starting a secure transfer…');

    try
    {
        const token = window.DiscordAuth?.GetSessionToken?.();
        const apiUrl = await Api.GetApiUrl();
        if (stale()) return;

        const res = await fetch(`${apiUrl}/download/bytes`, {
            mode: 'cors',
            credentials: 'include',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            signal: ac ? ac.signal : undefined
        });
        if (stale()) return;

        if (res.status === 401) throw imErr('home.install.errSession', 'Your Discord session expired. Log in again and retry.');
        if (res.status === 403) throw imErr('home.install.errForbidden', 'This account can\'t download right now. Open a ticket in Discord if you think that\'s wrong.');
        if (!res.ok) throw imErr('home.install.errServer', 'The download server didn\'t answer. Try again in a moment.');

        const bytes = await readWithProgress(res, pct => { if (!stale()) imSetProgress(pct); });
        if (stale()) return;

        imShowLoading('home.install.unpackingTitle', 'Unpacking the installer', 'home.install.unpackingSub', 'Almost there – putting the pieces together…');
        const files = await extractArchive(bytes);
        if (stale()) return;

        const deliverable = buildDeliverable(files);
        _lastDeliverable = deliverable;
        saveBlob(deliverable.blob, deliverable.name);

        imShowDone(deliverable.name);
    }
    catch (err)
    {
        if (stale() || (err && err.name === 'AbortError')) return;
        imShowError(err);
    }
    finally
    {
        if (myRun === _runId)
        {
            _installing = false;
            _dlAbort = null;
        }
    }
}
