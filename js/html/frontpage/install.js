import Api from '../../util/backend.js';
import { extractArchive, buildDeliverable, saveBlob } from '../../util/installer.js';

// Translate JS-rendered modal text. Falls back to the English literal while
// the language bundle is missing or a key is not defined yet, so a raw
// home.* key never reaches the page.
function T(key, fallback, vars) {
    try { return window.SheldonLang && SheldonLang.tf ? SheldonLang.tf(key, vars, fallback) : fallback; }
    catch (e) { return fallback; }
}

// Lumen download popup: warm glass card, Windows badge, three-step strip,
// progress track and clear recovery actions. Same install flow as before.
const MODAL_CSS = `
#install-modal {
    position: fixed; inset: 0; z-index: 9999;
    background: radial-gradient(80% 80% at 80% 0%, rgba(230,200,146,.12), transparent 60%), rgba(6,5,4,.78);
    backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    display: none; align-items: center; justify-content: center; padding: 18px;
    font-family: 'Inter', system-ui, -apple-system, sans-serif; box-sizing: border-box;
}
#install-modal *, #install-modal *::before, #install-modal *::after { box-sizing: border-box; }
#install-modal.show { display: flex; }
#install-modal .modal-box {
    position: relative; width: min(560px, 100%); max-height: calc(100vh - 36px); overflow-y: auto;
    background: linear-gradient(180deg, rgba(255,255,255,.07), rgba(255,255,255,.025));
    background-color: #13110e;
    border: 1px solid rgba(255,255,255,.1);
    border-radius: 30px; padding: 22px 24px 18px;
    box-shadow: 0 34px 80px rgba(0,0,0,.6), 0 0 60px rgba(199,157,97,.1), inset 0 1px 0 rgba(255,255,255,.08);
    color: #f4efe7; text-align: left;
    animation: imIn .38s cubic-bezier(.22,1,.36,1) both;
}
@keyframes imIn { from { opacity: 0; transform: translateY(14px) scale(.97); } }
#install-modal .im-x {
    position: absolute; right: 16px; top: 16px; width: 32px; height: 32px; border-radius: 999px;
    border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.04); color: #b8ad9c;
    cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0;
    transition: background .2s, color .2s;
}
#install-modal .im-x:hover { background: rgba(255,255,255,.1); color: #fff; }
#install-modal .im-x svg { width: 13px; height: 13px; }
#install-modal .im-head { display: flex; align-items: center; gap: 14px; padding-right: 38px; }
#install-modal .im-win {
    width: 56px; height: 56px; flex: none; border-radius: 16px; background: #f5f8fc;
    border: 1px solid rgba(255,255,255,.2); display: flex; align-items: center; justify-content: center;
    box-shadow: 0 12px 26px rgba(0,0,0,.35); overflow: hidden;
}
#install-modal .im-win img { width: 40px; height: 40px; object-fit: contain; display: block; }
#install-modal .modal-title {
    font-family: 'Space Grotesk', 'Inter', system-ui, sans-serif; font-size: 23px; font-weight: 600;
    letter-spacing: -.025em; line-height: 1.1; color: #fbf6ee; margin: 0;
}
#install-modal .modal-sub { font-size: 12px; color: #9b9182; margin-top: 4px; }
#install-modal .im-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; margin-top: 16px; }
#install-modal .im-step {
    border-radius: 18px; background: rgba(255,255,255,.045); border: 1px solid rgba(255,255,255,.07);
    padding: 11px 12px; min-width: 0;
}
#install-modal .im-step b {
    display: block; font-family: 'Space Grotesk', 'Inter', sans-serif; font-size: 11px; font-weight: 600;
    color: #f0d7a8; letter-spacing: .01em;
}
#install-modal .im-step span { display: block; font-size: 11px; color: #b8ad9c; margin-top: 3px; line-height: 1.4; }
#install-modal .loader {
    border: 3px solid rgba(255,255,255,.06); border-top-color: #c7b18f;
    border-radius: 50%; width: 28px; height: 28px;
    animation: modalSpin .8s linear infinite; margin: 16px auto 2px; display: none;
}
@keyframes modalSpin { to { transform: rotate(360deg); } }
#install-modal #im-progress-wrap {
    display: none; margin-top: 14px; border-radius: 18px; background: rgba(0,0,0,.28);
    border: 1px solid rgba(255,255,255,.06); padding: 12px 14px;
}
#install-modal .im-prog-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 8px; }
#install-modal #im-progress-label { font-size: 11.5px; color: #d9d0c2; font-weight: 500; }
#install-modal .im-pct { font-family: 'Space Grotesk', 'Inter', sans-serif; font-size: 12px; font-weight: 600; color: #f0d7a8; }
#install-modal .im-track { height: 7px; border-radius: 999px; background: rgba(255,255,255,.08); overflow: hidden; }
#install-modal #im-progress-bar {
    height: 100%; width: 0%; border-radius: 999px;
    background: linear-gradient(90deg,#c79d61,#f5e2bd); transition: width .2s ease;
}
#install-modal #im-actions, #install-modal #im-error-actions {
    display: none; gap: 10px; align-items: center; margin-top: 16px;
}
#install-modal .im-btn {
    flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 9px;
    height: 46px; padding: 0 16px; border-radius: 999px; cursor: pointer;
    font-family: inherit; font-size: 12.5px; font-weight: 600;
    border: 1px solid rgba(255,255,255,.13); background: rgba(255,255,255,.03); color: #e2d9cb;
    transition: transform .2s ease, filter .2s ease, background .2s ease;
}
#install-modal .im-btn:hover { background: rgba(255,255,255,.07); transform: translateY(-1px); }
#install-modal .im-btn.primary {
    border: 0; font-size: 13.5px; font-weight: 700; color: #1a1208;
    background: linear-gradient(120deg,#f5e2bd,#c79d61);
    box-shadow: 0 12px 26px rgba(230,200,146,.2);
}
#install-modal .im-btn.primary:hover { filter: brightness(1.05); }
#install-modal .im-btn-win {
    width: 22px; height: 22px; border-radius: 7px; background: #fff; flex: none;
    display: inline-flex; align-items: center; justify-content: center; overflow: hidden;
}
#install-modal .im-btn-win img { width: 15px; height: 15px; object-fit: contain; display: block; }
#install-modal .error-msg {
    display: none; margin-top: 14px; padding: 12px 14px; border-radius: 16px;
    background: rgba(248,113,113,.08); border: 1px solid rgba(248,113,113,.28);
    color: #ffb1a3; font-size: 12.5px; line-height: 1.45; font-weight: 500;
}
#install-modal .im-foot { margin: 12px 0 0; text-align: center; font-size: 10.5px; color: #8a7f70; line-height: 1.45; }
@media (max-width: 520px) {
    #install-modal .modal-box { padding: 20px 18px 16px; border-radius: 24px; }
    #install-modal .im-steps { grid-template-columns: 1fr; gap: 6px; }
    #install-modal .im-step { display: flex; align-items: baseline; gap: 8px; padding: 9px 12px; }
    #install-modal .im-step span { margin-top: 0; }
    #install-modal .modal-title { font-size: 20px; }
}
@media (prefers-reduced-motion: reduce) {
    #install-modal .modal-box { animation: none; }
    #install-modal .loader { animation-duration: 2s; }
}
`;

const WIN_IMG_SMALL = '<img src="/ui/windows-logo.png" alt="" width="15" height="15">';

const MODAL_HTML = `
<div id="install-modal">
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="im-title">
        <button type="button" class="im-x" id="im-x" aria-label="Close download popup" data-i18n-aria="home.install.closeAria">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke-linecap="round"/></svg>
        </button>
        <div class="im-head">
            <span class="im-win"><img src="/ui/windows-logo.png" alt="Windows logo" data-i18n-alt="home.install.winAlt" width="40" height="40"></span>
            <div>
                <div class="modal-title" id="im-title">You're two clicks from Sheldon.</div>
                <div class="modal-sub" id="im-sub">Windows 10 / 11 · 64-bit</div>
            </div>
        </div>
        <div class="im-steps">
            <div class="im-step"><b data-i18n="home.install.step1.title">01 · Download</b><span data-i18n="home.install.step1.desc">Save the installer or .7z archive.</span></div>
            <div class="im-step"><b data-i18n="home.install.step2.title">02 · Run it</b><span data-i18n="home.install.step2.desc">The Loader opens and checks updates.</span></div>
            <div class="im-step"><b data-i18n="home.install.step3.title">03 · Sign in</b><span data-i18n="home.install.step3.desc">Log in with Discord and you're in.</span></div>
        </div>
        <div id="im-loader" class="loader"></div>
        <div id="im-progress-wrap">
            <div class="im-prog-head"><span id="im-progress-label">Preparing your download</span><span class="im-pct" id="im-pct">0%</span></div>
            <div class="im-track"><div id="im-progress-bar"></div></div>
        </div>
        <div id="im-error" class="error-msg" role="alert"></div>
        <div id="im-actions">
            <button type="button" class="im-btn primary" id="im-save-again"><span class="im-btn-win">${WIN_IMG_SMALL}</span><span data-i18n="home.install.saveAgain">Save file again</span></button>
            <button type="button" class="im-btn" id="im-close-modal" data-i18n="home.install.close">Close</button>
        </div>
        <div id="im-error-actions">
            <button type="button" class="im-btn primary" id="im-fallback"><span class="im-btn-win">${WIN_IMG_SMALL}</span><span data-i18n="home.install.fallback">Get the .7z archive</span></button>
            <button type="button" class="im-btn" id="im-close-error" data-i18n="home.install.close">Close</button>
        </div>
        <p class="im-foot" id="im-foot">Saved to your device – if it didn't start, tap Save file. Help is one ticket away in Discord.</p>
    </div>
</div>
`;

let _inited = false;
let _lastDeliverable = null;
let _installing = false;

let imModal, imLoader, imTitle, imSub, imProgressWrap, imProgressBar,
    imProgressLabel, imPct, imActions, imError, imErrorActions, imFoot;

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

    const imX = document.getElementById('im-x');
    const imSaveAgain = document.getElementById('im-save-again');
    const imClose = document.getElementById('im-close-modal');
    const imFallback = document.getElementById('im-fallback');
    const imCloseError = document.getElementById('im-close-error');

    const closeModal = () => imModal.classList.remove('show');
    imClose?.addEventListener('click', closeModal);
    imCloseError?.addEventListener('click', closeModal);
    imX?.addEventListener('click', closeModal);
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
    if (!imState || !imModal) return;
    imClearState();
    imModal.classList.add('show');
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
        imSub.textContent = T('home.install.sub', 'Windows 10 / 11 · 64-bit');
        if (imProgressWrap) imProgressWrap.style.display = 'block';
        if (imProgressLabel) imProgressLabel.textContent = n >= 100 ? T('home.install.finishing', 'Finishing up') : T('home.install.downloading', 'Downloading the installer');
        if (imPct) imPct.textContent = n + '%';
        if (imProgressBar) imProgressBar.style.width = n + '%';
        if (imFoot) { imFoot.style.display = 'block'; imFoot.textContent = T('home.install.footSaved', 'Saved to your device – if it didn\'t start, tap Save file. Help is one ticket away in Discord.'); }
        return;
    }

    if (imState.kind === 'done') {
        imTitle.textContent = T('home.install.doneTitle', 'Installer ready ✓');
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
    _lastDeliverable = null;

    imShowLoading('home.install.preparing', 'Preparing your download', 'home.install.starting', 'Starting a secure transfer…');

    try
    {
        const token = window.DiscordAuth?.GetSessionToken?.();
        const apiUrl = await Api.GetApiUrl();

        const res = await fetch(`${apiUrl}/download/bytes`, {
            mode: 'cors',
            credentials: 'include',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined
        });

        if (res.status === 401) throw imErr('home.install.errSession', 'Your Discord session expired. Log in again and retry.');
        if (res.status === 403) throw imErr('home.install.errForbidden', 'This account can\'t download right now. Open a ticket in Discord if you think that\'s wrong.');
        if (!res.ok) throw imErr('home.install.errServer', 'The download server didn\'t answer. Try again in a moment.');

        const bytes = await readWithProgress(res, imSetProgress);

        imShowLoading('home.install.unpackingTitle', 'Unpacking the installer', 'home.install.unpackingSub', 'Almost there – putting the pieces together…');
        const files = await extractArchive(bytes);

        const deliverable = buildDeliverable(files);
        _lastDeliverable = deliverable;
        saveBlob(deliverable.blob, deliverable.name);

        imShowDone(deliverable.name);
    }
    catch (err)
    {
        imShowError(err);
    }
    finally
    {
        _installing = false;
    }
}
