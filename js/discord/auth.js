import Api from '../util/backend.js';

// Shared i18n helpers: language.js may not be loaded yet when this module
// evaluates (topbar.js injects it asynchronously), so always keep the English
// fallback and let applyStrings() pick up data-i18n markup once it exists.
function T(key, fallback, vars)
{
    try { return window.SheldonLang && window.SheldonLang.tf ? window.SheldonLang.tf(key, vars, fallback) : fallback; }
    catch(e) { return fallback; }
}

function applyOverlayStrings()
{
    try { if(window.SheldonLang && typeof window.SheldonLang.applyStrings === 'function') window.SheldonLang.applyStrings(); } catch(e) {}
}

function escAttr(s)
{
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const USER_CACHE_KEY = 'sheldon_cached_user';
const USER_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// Display-only snapshot of the last server-confirmed Discord user. It keeps the
// header signed in through a dropped connection, and never counts as proof that
// the session is still valid – server checks stay authoritative.
function sanitizeUser(u)
{
    if(!u || typeof u !== 'object' || !u.id) return null;
    const avatar = typeof u.avatar === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u.avatar) ? u.avatar : '';
    const balance = Number(u.balance);
    return {
        id: String(u.id),
        username: typeof u.username === 'string' ? u.username : '',
        globalName: typeof u.globalName === 'string' && u.globalName ? u.globalName : (typeof u.global_name === 'string' ? u.global_name : ''),
        avatar,
        balance: Number.isFinite(balance) ? balance : 0,
        reseller: u.reseller || 0
    };
}

function cacheUser(user)
{
    const safe = sanitizeUser(user);
    if(!safe) return;
    try
    {
        localStorage.setItem(USER_CACHE_KEY, JSON.stringify({ data: safe, timestamp: Date.now() }));
    }
    catch(e) {}
}

function readCachedUser()
{
    try
    {
        const raw = localStorage.getItem(USER_CACHE_KEY);
        if(!raw) return null;
        const item = JSON.parse(raw);
        if(!item || !item.data || Date.now() - Number(item.timestamp || 0) > USER_CACHE_TTL_MS)
        {
            localStorage.removeItem(USER_CACHE_KEY);
            return null;
        }
        return sanitizeUser(item.data);
    }
    catch(e)
    {
        return null;
    }
}

export async function CheckAuthStatus()
{
    const token = DiscordAuth.GetSessionToken();
    let timer = null;

    try
    {
        const apiUrl = await Api.GetApiUrl();
        const endpoint = `${apiUrl}/discord/me`;

        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
        const response = await fetch(endpoint, {
            method: 'GET',
            mode: 'cors',
            credentials: 'include',
            headers: token
                ? { Authorization: `Bearer ${token}` }
                : undefined,
            signal: controller ? controller.signal : undefined
        });

        let data = null;
        try { data = await response.json(); } catch(e) { data = null; }

        if(response.ok && data && data.success && data.loggedIn && data.user)
        {
            const user = sanitizeUser(data.user) || data.user;
            DiscordAuth.currentUser = user;
            cacheUser(user);
            UpdateUI(true, user);
            return true;
        }

        // Only an explicit 2xx "not logged in" from the backend ends the session.
        // HTTP failures and HTML challenge pages are treated as transient below.
        if(response.ok && data && (data.success === false || data.loggedIn === false))
        {
            DiscordAuth.currentUser = null;
            if(token)
            {
                DiscordAuth.DeleteSessionToken();
            }
            UpdateUI();
            return false;
        }

        throw new Error('Unexpected auth response');
    }
    catch(error)
    {
        // Network error, challenge page, or transient server failure: never log the
        // visitor out and never clear the token. Re-assert the last known identity so
        // the header stays signed in through a connection drop. Still return false:
        // callers that need a server-verified answer (login confirmation, payments)
        // must not treat an unreachable backend as proof that a planted token is valid.
        if(window.AuthLoading) window.AuthLoading.hide();
        const known = DiscordAuth.currentUser || (token ? readCachedUser() : null);
        if(known)
        {
            DiscordAuth.currentUser = known;
            UpdateUI(true, known);
        }
        return false;
    }
    finally
    {
        if(timer) clearTimeout(timer);
    }
}
function UpdateUI(loggedIn, user = null)
{
    // The loading veil stays up until the auth check settles on a definite
    // answer (logged in or not) – never leave the page covered.
    if(window.AuthLoading) window.AuthLoading.hide();

    const discordBtn = document.getElementById('discord-login-btn');
    const userProfileTrigger = document.getElementById('user-profile-trigger');

    // Hero call-to-action keeps the translated "Download" label in both states.
    // The click behaviour reads login state at click time (prompts Discord login
    // when logged out), so we only ensure the label is never clobbered here.
    const heroCta = document.getElementById('hero-cta');
    if(heroCta)
    {
        let want = 'Download for Windows';
        try { if(window.SheldonLang) want = window.SheldonLang.t('hero.download'); } catch(e) {}
        if(heroCta.textContent.trim() !== want)
            heroCta.textContent = want;
    }

    if(loggedIn)
    {
        if(userProfileTrigger)
        {
            userProfileTrigger.classList.remove('hidden');

            const nameEl = userProfileTrigger.querySelector('.user-name');
            if(nameEl)
            {
                nameEl.textContent = user.globalName || user.username;
            }

            const avatarEl = userProfileTrigger.querySelector('.user-avatar');
            const defaultAvatarEl = userProfileTrigger.querySelector('.default-avatar');

            if(avatarEl && user.avatar)
            {
                avatarEl.src = user.avatar;
                avatarEl.classList.remove('hidden');
                if(defaultAvatarEl) defaultAvatarEl.classList.add('hidden');
            }

            // Show balance next to username
            const balanceEl = userProfileTrigger.querySelector('.user-balance');
            if(balanceEl)
            {
                const balance = user.balance !== undefined ? user.balance : 0;
                balanceEl.textContent = T('account.balance', 'Balance: {amount}', { amount: Number(balance).toFixed(1) });
                balanceEl.classList.remove('hidden');
            }
            else
            {
                const balanceSpan = document.createElement('span');
                balanceSpan.className = 'user-balance text-[0.6rem] font-bold text-[#c7b18f] tracking-wider leading-none';
                balanceSpan.style.marginTop = '1px';
                balanceSpan.textContent = T('account.balance', 'Balance: {amount}', { amount: Number(user.balance || 0).toFixed(1) });
                const textRight = userProfileTrigger.querySelector('.text-right');
                if(textRight) textRight.appendChild(balanceSpan);
            }
        }

        if(discordBtn)
        {
            // Logged in: hide the button – the account menu's "Sign out" is the
            // logout path now. The logged-out branch below removes `hidden` and
            // restores the "Login" label, so the button reappears after sign-out.
            discordBtn.classList.add('hidden');
            discordBtn.classList.remove('is-authed', 'is-loading');
        }
    }
    else
    {
        DiscordAuth.currentUser = null;

        if(userProfileTrigger)
        {
            userProfileTrigger.classList.add('hidden');
            const balanceEl = userProfileTrigger.querySelector('.user-balance');
            if(balanceEl) balanceEl.classList.add('hidden');
        }
        if(discordBtn)
        {
            discordBtn.classList.remove('hidden', 'is-authed', 'is-loading');
            discordBtn.setAttribute('aria-label', T('nav.signin.aria', 'Sign in with Discord'));

            const loginTxt = discordBtn.querySelector('#discord-login-txt');
            if(loginTxt)
            {
                loginTxt.textContent = T('nav.signin', 'Sign in');
                // Restore the mobile-hidden behaviour (icon-only on small screens).
                loginTxt.classList.add('hidden');
            }
        }
    }
}

class DiscordUser {
    constructor(id, username, globalName, avatar) {
        this.id = id;
        this.username = username;
        this.globalName = globalName;
        this.avatar = avatar;
    }

    get Avatar() {
        if(this.avatar) {
            return `https://cdn.discordapp.com/avatars/${this.id}/${this.avatar}.png?size=256`;
        }
        return null;
    }

    get Displayname() {
        return this.globalName || this.username;
    }
}

// ---------------------------------------------------------------------------
// Type Overlay login UI. A borderless, typographic sign-in sheet shared by the
// chooser, waiting, code, success and error screens. Static copy + real
// <button>/<input> controls; dynamic text always goes through textContent.
// ---------------------------------------------------------------------------
const LOGIN_UI_CSS = `
#discord-app-overlay { position: fixed; inset: 0; z-index: 99999; display: flex; padding: 24px; overflow-y: auto; background: rgba(4, 4, 6, 0.78); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); opacity: 0; transition: opacity 0.2s ease; font-family: 'Inter', system-ui, -apple-system, sans-serif; color: #ede9e1; text-align: center; }
#discord-app-overlay.is-in { opacity: 1; }
#discord-app-overlay *, #discord-app-overlay *::before, #discord-app-overlay *::after { box-sizing: border-box; }
#discord-app-overlay .dlp-glow { position: fixed; inset: 0; pointer-events: none; background: radial-gradient(56% 52% at 50% 44%, rgba(199, 177, 143, 0.16), transparent 72%); }
#discord-app-overlay .dlp-ghostmark { position: fixed; left: 50%; top: 20%; transform: translate(-50%, -50%); font-weight: 900; font-size: clamp(84px, 20vw, 168px); line-height: 1; letter-spacing: -0.055em; color: rgba(255, 255, 255, 0.045); white-space: nowrap; pointer-events: none; user-select: none; }
#discord-app-overlay .dlp-close { position: fixed; top: 22px; right: 22px; width: 44px; height: 44px; padding: 0; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 999px; background: rgba(255, 255, 255, 0.03); color: #8b8275; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: color 0.15s ease, border-color 0.15s ease; }
#discord-app-overlay .dlp-close:hover { color: #fff; border-color: rgba(255, 255, 255, 0.2); }
#discord-app-overlay .dlp-stage { position: relative; z-index: 1; margin: auto; width: 100%; max-width: 560px; display: flex; flex-direction: column; align-items: center; }
#discord-app-overlay .dlp-eyebrow { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 9.5px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: #c7b18f; }
#discord-app-overlay .dlp-eyebrow.is-error { color: #f0a48c; }
#discord-app-overlay .dlp-title { margin: 14px 0 0; font-size: clamp(34px, 7vw, 56px); line-height: 0.98; font-weight: 700; letter-spacing: -0.04em; color: #fbf7f0; }
#discord-app-overlay .dlp-title.is-mid { font-size: clamp(30px, 6vw, 52px); }
#discord-app-overlay .dlp-title.is-small { font-size: clamp(28px, 5.4vw, 48px); }
#discord-app-overlay .dlp-sub { margin: 14px 0 0; font-size: 14px; line-height: 1.55; color: #a79d8e; }
#discord-app-overlay .dlp-controls { margin-top: 24px; width: 380px; max-width: 100%; display: flex; flex-direction: column; align-items: stretch; }
#discord-app-overlay .dlp-picker { display: flex; gap: 2px; padding: 4px; border-radius: 16px; border: 1px solid rgba(255, 255, 255, 0.08); background: rgba(255, 255, 255, 0.035); }
#discord-app-overlay .dlp-chip { flex: 1 1 0; min-width: 0; height: 44px; padding: 0 4px; border-radius: 12px; border: 1px solid transparent; background: transparent; color: #a79d8e; font-family: inherit; font-size: 13px; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; transition: color 0.15s ease, background 0.15s ease, border-color 0.15s ease; }
#discord-app-overlay .dlp-chip:hover { color: #e7dfd2; }
#discord-app-overlay .dlp-chip[aria-pressed="true"] { background: rgba(240, 215, 168, 0.14); border-color: rgba(240, 215, 168, 0.34); color: #f0d7a8; }
#discord-app-overlay .dlp-btn { cursor: pointer; font-family: inherit; transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease; }
#discord-app-overlay .dlp-btn:disabled { cursor: default; opacity: 0.6; }
#discord-app-overlay .dlp-primary { height: 48px; padding: 0 26px; border: 0; border-radius: 14px; background: #fff; color: #0a0a0a; font-size: 14px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 10px; }
#discord-app-overlay .dlp-primary:hover:not(:disabled) { background: #f0d7a8; }
#discord-app-overlay .dlp-primary.is-wide { width: 100%; padding: 0 16px; }
#discord-app-overlay .dlp-outline { height: 48px; padding: 0 22px; border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 14px; background: rgba(255, 255, 255, 0.04); color: #fff; font-size: 14px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
#discord-app-overlay button.dlp-outline.is-compact { height: 44px; padding: 0 20px; border-radius: 12px; font-size: 13px; font-weight: 700; }
#discord-app-overlay .dlp-outline:hover:not(:disabled) { border-color: rgba(255, 255, 255, 0.3); background: rgba(255, 255, 255, 0.07); }
#discord-app-overlay .dlp-ghost { min-height: 44px; padding: 0 14px; border: 0; border-radius: 12px; background: transparent; color: #a79d8e; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
#discord-app-overlay .dlp-ghost:hover:not(:disabled) { color: #fff; }
#discord-app-overlay .dlp-hint { margin: 12px 0 0; font-size: 12.5px; line-height: 1.5; color: #a79d8e; }
#discord-app-overlay .dlp-row { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
#discord-app-overlay .dlp-row.is-tight { margin-top: 4px; gap: 2px; }
#discord-app-overlay .dlp-spinner { width: 30px; height: 30px; border-radius: 999px; border: 2px solid rgba(255, 255, 255, 0.12); border-top-color: #c7b18f; animation: dlpSpin 1.1s linear infinite; }
@keyframes dlpSpin { to { transform: rotate(360deg); } }
#discord-app-overlay .dlp-spinner + .dlp-eyebrow, #discord-app-overlay .dlp-check + .dlp-eyebrow, #discord-app-overlay .dlp-mark + .dlp-eyebrow { margin-top: 18px; }
#discord-app-overlay .dlp-code { margin-top: 24px; width: 318px; max-width: 100%; display: flex; gap: 6px; }
#discord-app-overlay .dlp-code input { flex: 1 1 0; min-width: 0; width: 100%; height: 52px; padding: 0; border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.1); background: rgba(0, 0, 0, 0.4); color: #ece6dc; font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 22px; font-weight: 700; text-align: center; text-transform: uppercase; outline: none; caret-color: #f0d7a8; }
#discord-app-overlay .dlp-code input:first-child { border-color: rgba(199, 177, 143, 0.42); color: #f0d7a8; }
#discord-app-overlay .dlp-code input:focus { border-color: rgba(240, 215, 168, 0.6); box-shadow: 0 0 0 3px rgba(199, 177, 143, 0.14); }
#discord-app-overlay .dlp-code input.is-error { border-color: rgba(240, 100, 70, 0.55); }
#discord-app-overlay .dlp-code-hint { min-height: 18px; margin: 8px 0 0; font-size: 12.5px; line-height: 1.45; color: #a79d8e; }
#discord-app-overlay .dlp-code-hint.is-error { color: #f0a48c; }
#discord-app-overlay .dlp-code-hint.is-good { color: #f0d7a8; }
#discord-app-overlay .dlp-check { width: 56px; height: 56px; border-radius: 999px; background: linear-gradient(140deg, #f7e3ba, #c79d61); display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 0 0 8px rgba(199, 177, 143, 0.1); }
#discord-app-overlay .dlp-mark { width: 46px; height: 46px; border-radius: 13px; border: 1px solid rgba(239, 120, 90, 0.3); background: rgba(239, 120, 90, 0.1); color: #f0a48c; display: inline-flex; align-items: center; justify-content: center; }
@media (max-width: 440px) {
  #discord-app-overlay { padding: 20px 16px; }
  #discord-app-overlay .dlp-close { top: 14px; right: 14px; }
  #discord-app-overlay .dlp-chip { font-size: 12px; gap: 4px; }
  #discord-app-overlay .dlp-primary, #discord-app-overlay .dlp-outline { padding: 0 18px; }
}
@media (prefers-reduced-motion: reduce) {
  #discord-app-overlay { transition: none; }
  #discord-app-overlay .dlp-spinner { animation: none; }
}
`;

const DLP_CLYDE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.3 4.4a19.8 19.8 0 0 0-4.9-1.5l-.6 1.2a18.3 18.3 0 0 0-5.5 0l-.6-1.2a19.7 19.7 0 0 0-4.9 1.5C.5 9.1-.3 13.6.1 18a19.9 19.9 0 0 0 6 3l1.3-2a12.3 12.3 0 0 1-1.9-.9l.5-.4a14.2 14.2 0 0 0 12 0l.5.4c-.6.4-1.2.7-1.9.9l1.3 2a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.6zM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4S9.2 15.3 8 15.3zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4z"/></svg>';
const DLP_KEYPAD = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="7.5" r="2.4"/><circle cx="12" cy="7.5" r="2.4"/><circle cx="19" cy="7.5" r="2.4"/><circle cx="5" cy="16.5" r="2.4"/><circle cx="12" cy="16.5" r="2.4"/><circle cx="19" cy="16.5" r="2.4"/></svg>';
const DLP_CLOSE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const DLP_CHECK = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1a1208" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const DLP_ALERT = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 8v5"/><path d="M12 16.5h.01"/><circle cx="12" cy="12" r="9"/></svg>';

// Quick-login screens are painted imperatively (no LoginUI spec), so each
// paint leaves a closure here that re-applies its copy on sheldon:lang.
let quickRetranslate = null;

const LoginUI = {
    styleId: 'discord-login-ui-style',
    _last: null,

    injectStyle()
    {
        if(document.getElementById(this.styleId)) return;
        const style = document.createElement('style');
        style.id = this.styleId;
        style.textContent = LOGIN_UI_CSS;
        document.head.appendChild(style);
    },

    mount()
    {
        this.injectStyle();
        const existing = document.querySelector('#discord-app-overlay');
        if(existing) existing.remove();
        this._last = null;
        const overlay = document.createElement('div');
        overlay.id = 'discord-app-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'discord-app-title');
        overlay.innerHTML =
            '<div class="dlp-glow" aria-hidden="true"></div>' +
            '<div class="dlp-ghostmark" aria-hidden="true">SHELDON</div>' +
            '<button id="discord-app-close" class="dlp-close" type="button" data-i18n-aria="auth.closeAria" aria-label="Close">' + DLP_CLOSE + '</button>' +
            '<div id="discord-app-modal" class="dlp-stage"></div>';
        document.body.appendChild(overlay);
        applyOverlayStrings();
        return overlay;
    },

    stage()
    {
        return document.querySelector('#discord-app-modal');
    },

    // Re-run the current screen against its stored spec so copy follows a
    // language switch even while the overlay stays open. Callbacks are the
    // same closures the flow passed in, so behaviour is untouched.
    rerender()
    {
        const last = this._last;
        if(!last) return;
        const modal = this.stage();
        if(!modal) return;
        if(last.type === 'choose') this.choose(last.spec);
        else if(last.type === 'code') this.code(last.spec);
        else if(last.type === 'wait') this.wait(last.spec);
        else if(last.type === 'success') this.success(last.spec);
        else if(last.type === 'error') this.error(last.spec);
    },

    focus(el)
    {
        if(!el) return;
        requestAnimationFrame(() => { try { el.focus({ preventScroll: true }); } catch(e) {} });
    },

    makeButton(a)
    {
        const btn = document.createElement('button');
        btn.type = 'button';
        if(a.id) btn.id = a.id;
        btn.className = 'dlp-btn ' + (a.variant === 'ghost' ? 'dlp-ghost' : a.variant === 'primary' ? 'dlp-primary' : 'dlp-outline') + (a.compact ? ' is-compact' : '');
        if(a.html) btn.innerHTML = a.html;
        btn.appendChild(document.createTextNode(a.labelKey ? T(a.labelKey, a.label) : a.label));
        if(a.onClick) btn.addEventListener('click', a.onClick);
        return btn;
    },

    choose(spec)
    {
        const modal = this.stage();
        if(!modal) return;
        this._last = { type: 'choose', spec: spec };
        const state = { method: spec.method === 'browser' || spec.method === 'code' ? spec.method : 'app' };
        const hints = {
            app: ['auth.hint.app', 'Opens the Discord app on this PC.'],
            browser: ['auth.hint.browser', 'Opens Discord in a popup window.'],
            code: ['auth.hint.code', 'Type the 6-character code from the browser tab.']
        };
        modal.innerHTML =
            '<div class="dlp-eyebrow" data-i18n="auth.choose.eyebrow">DISCORD LOGIN</div>' +
            '<h2 id="discord-app-title" class="dlp-title" data-i18n="auth.choose.title">Sign in to Sheldon.</h2>' +
            '<p class="dlp-sub" data-i18n="auth.choose.sub">One Discord approval. That\'s it.</p>' +
            '<div class="dlp-controls">' +
                '<div class="dlp-picker" role="group" data-i18n-aria="auth.choose.methodAria" aria-label="Sign-in method">' +
                    '<button type="button" class="dlp-chip" data-method="app" aria-pressed="' + (state.method === 'app') + '">' + DLP_CLYDE + '<span data-i18n="auth.method.app">Use App</span></button>' +
                    '<button type="button" class="dlp-chip" data-method="browser" aria-pressed="' + (state.method === 'browser') + '">' + DLP_CLYDE + '<span data-i18n="auth.method.browser">Use Browser</span></button>' +
                    '<button type="button" class="dlp-chip" data-method="code" aria-pressed="' + (state.method === 'code') + '">' + DLP_KEYPAD + '<span data-i18n="auth.method.code">Use Code</span></button>' +
                '</div>' +
                '<button id="dlp-continue" type="button" class="dlp-btn dlp-primary is-wide" style="margin-top: 10px;" data-i18n="auth.continue">Continue</button>' +
                '<p class="dlp-hint" id="dlp-method-hint"></p>' +
            '</div>';
        applyOverlayStrings();
        const hint = modal.querySelector('#dlp-method-hint');
        const sync = () =>
        {
            hint.textContent = T(hints[state.method][0], hints[state.method][1]);
            modal.querySelectorAll('.dlp-chip').forEach((chip) =>
            {
                chip.setAttribute('aria-pressed', chip.dataset.method === state.method ? 'true' : 'false');
            });
            if(spec.onPick) spec.onPick(state.method);
        };
        modal.querySelectorAll('.dlp-chip').forEach((chip) =>
        {
            chip.addEventListener('click', () => { state.method = chip.dataset.method; spec.method = state.method; sync(); });
        });
        modal.querySelector('#dlp-continue').addEventListener('click', () => spec.onContinue(state.method));
        hint.textContent = T(hints[state.method][0], hints[state.method][1]);
    },

    code(spec)
    {
        const modal = this.stage();
        if(!modal) return;
        this._last = { type: 'code', spec: spec };
        const verify = spec.verify;
        // Re-render on a language switch: remember typed digits, visible hint
        // and busy state so the screen carries over instead of resetting.
        const prevInputs = Array.from(modal.querySelectorAll('.dlp-code-digit'));
        const prevHintEl = modal.querySelector('#auth-code-hint');
        const prevSubmit = modal.querySelector('#auth-code-submit');
        const prev = prevInputs.length ? {
            vals: prevInputs.map((i) => i.value),
            hint: prevHintEl ? prevHintEl.textContent : '',
            hintKey: prevHintEl ? (prevHintEl.dataset.hintKey || '') : '',
            hintFb: prevHintEl ? (prevHintEl.dataset.hintFb || '') : '',
            hintCls: prevHintEl ? prevHintEl.className : '',
            busy: !!(prevSubmit && prevSubmit.disabled)
        } : null;
        const digitInputs = [1, 2, 3, 4, 5, 6].map((n) =>
            '<input class="dlp-code-digit" type="text" inputmode="text" maxlength="1" ' +
            (n === 1 ? 'autocomplete="one-time-code" ' : 'autocomplete="off" ') +
            'autocapitalize="characters" spellcheck="false" aria-label="' + escAttr(T('auth.code.charAria', 'Code character {n}', { n: n })) + '">'
        ).join('');
        modal.innerHTML =
            '<div class="dlp-eyebrow" data-i18n="auth.code.eyebrow">ONE STEP LEFT</div>' +
            '<h2 id="discord-app-title" class="dlp-title is-mid" data-i18n="auth.code.title">Type the code.</h2>' +
            '<p class="dlp-sub" data-i18n="auth.code.sub">Six characters from the browser tab.</p>' +
            '<div class="dlp-code" role="group" data-i18n-aria="auth.code.groupAria" aria-label="6-character login code">' +
                digitInputs +
            '</div>' +
            '<div class="dlp-row">' +
                '<button id="auth-code-submit" type="button" class="dlp-btn dlp-primary" data-i18n="auth.code.submit">Verify code</button>' +
                '<button id="auth-use-browser" type="button" class="dlp-btn dlp-outline" style="height: 48px;" data-i18n="auth.useBrowser">Use Browser</button>' +
            '</div>' +
            '<p id="auth-code-hint" class="dlp-code-hint" role="status" aria-live="polite"></p>';
        applyOverlayStrings();

        const inputs = Array.from(modal.querySelectorAll('.dlp-code-digit'));
        const submit = modal.querySelector('#auth-code-submit');
        const hint = modal.querySelector('#auth-code-hint');
        const sanitize = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        let busy = false;

        const setHint = (msg, kind, key, fb) =>
        {
            hint.textContent = msg || '';
            hint.className = 'dlp-code-hint' + (kind ? ' is-' + kind : '');
            if(key) { hint.dataset.hintKey = key; hint.dataset.hintFb = fb || ''; }
            else { delete hint.dataset.hintKey; delete hint.dataset.hintFb; }
            inputs.forEach((i) => i.classList.toggle('is-error', kind === 'error'));
        };
        const setBusy = (on) =>
        {
            busy = on;
            submit.disabled = on;
            submit.textContent = on ? T('auth.code.checking', 'Checking…') : T('auth.code.submit', 'Verify code');
            inputs.forEach((i) => { i.readOnly = on; });
        };
        const fillFrom = (text, start) =>
        {
            const chars = sanitize(text).split('');
            let idx = start;
            for(const ch of chars)
            {
                if(idx >= inputs.length) break;
                inputs[idx].value = ch;
                idx++;
            }
            const next = inputs[Math.min(idx, inputs.length - 1)];
            if(next) { next.focus({ preventScroll: true }); try { next.select(); } catch(e) {} }
            setHint('', '');
        };
        const doSubmit = async () =>
        {
            if(busy) return;
            const raw = inputs.map((i) => i.value).join('');
            if(raw.length !== 6)
            {
                setHint(T('auth.code.hint.allSix', 'Enter all six characters.'), 'error', 'auth.code.hint.allSix', 'Enter all six characters.');
                const empty = inputs.find((i) => !i.value) || inputs[0];
                if(empty) empty.focus({ preventScroll: true });
                return;
            }
            setBusy(true);
            setHint(T('auth.code.hint.checking', 'Checking code…'), '', 'auth.code.hint.checking', 'Checking code…');
            let result = null;
            try { result = await verify(raw); } catch(e) { result = { status: 'error', message: T('auth.error.network', 'Network error – try again.'), key: 'auth.error.network', fb: 'Network error – try again.' }; }
            setBusy(false);
            if(result) setHint(result.message || '', result.status === 'ok' ? 'good' : result.status === 'error' ? 'error' : '', result.key, result.fb);
        };

        inputs.forEach((input, i) =>
        {
            input.addEventListener('input', () =>
            {
                const clean = sanitize(input.value);
                if(clean.length > 1) { fillFrom(clean, i); return; }
                input.value = clean;
                if(clean && i < inputs.length - 1) inputs[i + 1].focus({ preventScroll: true });
                setHint('', '');
            });
            input.addEventListener('keydown', (e) =>
            {
                if(e.key === 'Backspace' && !input.value && i > 0)
                {
                    e.preventDefault();
                    inputs[i - 1].value = '';
                    inputs[i - 1].focus({ preventScroll: true });
                    setHint('', '');
                }
                else if(e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); inputs[i - 1].focus({ preventScroll: true }); }
                else if(e.key === 'ArrowRight' && i < inputs.length - 1) { e.preventDefault(); inputs[i + 1].focus({ preventScroll: true }); }
                else if(e.key === 'Enter') { e.preventDefault(); doSubmit(); }
            });
            input.addEventListener('paste', (e) =>
            {
                const text = e.clipboardData ? e.clipboardData.getData('text') : '';
                if(!text) return;
                e.preventDefault();
                const clean = sanitize(text);
                fillFrom(clean, clean.length >= 6 ? 0 : i);
            });
            input.addEventListener('focus', () => { try { input.select(); } catch(e) {} });
        });
        submit.addEventListener('click', doSubmit);
        const browserBtn = modal.querySelector('#auth-use-browser');
        if(browserBtn) browserBtn.addEventListener('click', () => { if(spec.onUseBrowser) spec.onUseBrowser(); });

        if(prev)
        {
            inputs.forEach((inp, idx) => { if(prev.vals[idx]) inp.value = prev.vals[idx]; });
            const prevKind = prev.hintCls.indexOf('is-error') >= 0 ? 'error' : prev.hintCls.indexOf('is-good') >= 0 ? 'good' : '';
            if(prev.hintKey) setHint(T(prev.hintKey, prev.hintFb || prev.hint), prevKind, prev.hintKey, prev.hintFb);
            else if(prev.hint) setHint(prev.hint, prevKind);
            if(prev.busy)
            {
                submit.disabled = true;
                submit.textContent = T('auth.code.checking', 'Checking…');
                inputs.forEach((i) => { i.readOnly = true; });
            }
            return;
        }

        if(spec.initialHint) setHint(spec.initialHint, '');
        this.focus(inputs[0]);
    },

    wait(spec)
    {
        const modal = this.stage();
        if(!modal) return;
        this._last = { type: 'wait', spec: spec };
        modal.innerHTML =
            '<span class="dlp-spinner" aria-hidden="true"></span>' +
            '<div class="dlp-eyebrow"></div>' +
            '<h2 id="discord-app-title" class="dlp-title is-mid"></h2>' +
            '<p class="dlp-sub"></p>' +
            '<div class="dlp-row" data-actions></div>';
        modal.querySelector('.dlp-eyebrow').textContent = spec.eyebrowKey
            ? T(spec.eyebrowKey, spec.eyebrow || 'WAITING FOR DISCORD')
            : (spec.eyebrow || T('auth.wait.eyebrow', 'WAITING FOR DISCORD'));
        modal.querySelector('h2').textContent = spec.headingKey ? T(spec.headingKey, spec.heading) : spec.heading;
        modal.querySelector('.dlp-sub').textContent = spec.subKey ? T(spec.subKey, spec.sub) : spec.sub;
        const row = modal.querySelector('[data-actions]');
        (spec.actions || []).forEach((a, i) =>
        {
            row.appendChild(this.makeButton(i === 0 && a.variant !== 'ghost' ? Object.assign({ compact: true }, a) : a));
        });
        if(spec.links && spec.links.length)
        {
            const row2 = document.createElement('div');
            row2.className = 'dlp-row is-tight';
            spec.links.forEach((a) => row2.appendChild(this.makeButton(a)));
            modal.appendChild(row2);
        }
        const first = row.querySelector('button');
        if(first) this.focus(first);
    },

    success(spec)
    {
        const modal = this.stage();
        if(!modal) return;
        this._last = { type: 'success', spec: spec };
        modal.innerHTML =
            '<span class="dlp-check" aria-hidden="true">' + DLP_CHECK + '</span>' +
            '<div class="dlp-eyebrow" data-i18n="auth.success.eyebrow">SIGNED IN</div>' +
            '<h2 id="discord-app-title" class="dlp-title is-mid"></h2>' +
            '<p class="dlp-sub" data-i18n="auth.success.sub">Session ready on this browser.</p>' +
            '<div class="dlp-row"><button id="dlp-open-dashboard" type="button" class="dlp-btn dlp-primary" data-i18n="auth.success.open">Open dashboard</button></div>';
        applyOverlayStrings();
        modal.querySelector('h2').textContent = spec.name
            ? T('auth.success.named', "You're in, {name}.", { name: spec.name })
            : T('auth.success.plain', "You're in.");
        const btn = modal.querySelector('#dlp-open-dashboard');
        btn.addEventListener('click', () => { if(spec.onOpen) spec.onOpen(); });
        this.focus(btn);
    },

    error(spec)
    {
        const modal = this.stage();
        if(!modal) return;
        this._last = { type: 'error', spec: spec };
        modal.innerHTML =
            '<span class="dlp-mark" aria-hidden="true">' + DLP_ALERT + '</span>' +
            '<div class="dlp-eyebrow is-error"></div>' +
            '<h2 id="discord-app-title" class="dlp-title is-small"></h2>' +
            '<p class="dlp-sub"></p>' +
            '<div class="dlp-row" data-actions></div>';
        modal.querySelector('.dlp-eyebrow').textContent = spec.eyebrowKey
            ? T(spec.eyebrowKey, spec.eyebrow || 'SIGN-IN FAILED')
            : (spec.eyebrow || T('auth.error.eyebrow', 'SIGN-IN FAILED'));
        modal.querySelector('h2').textContent = spec.titleKey ? T(spec.titleKey, spec.title) : spec.title;
        modal.querySelector('.dlp-sub').textContent = spec.subKey ? T(spec.subKey, spec.sub) : spec.sub;
        const row = modal.querySelector('[data-actions]');
        [spec.primary, spec.secondary].filter(Boolean).forEach((a) => row.appendChild(this.makeButton(a)));
        const first = row.querySelector('button');
        if(first) this.focus(first);
    }
};

const DiscordAuth = {
    currentUser: null,
    
    // api request
    async Login()
    {
        const apiUrl = await Api.GetApiUrl();
        const response = await fetch(`${apiUrl}/discord/login`);
        const data = await response.json();

        // Only follow the URL if it actually points at Discord's OAuth endpoint. Guards
        // against a compromised backend response (or a cache-poisoned Api.GetApiUrl)
        // returning `javascript:...` or an off-domain phishing URL.
        if(typeof data.url === 'string' && /^https:\/\/discord\.com\//i.test(data.url)) {
            window.location.href = data.url;
        }
    },
    async Logout()
    {
        const apiUrl = await Api.GetApiUrl();
        const token = this.GetSessionToken();

        // Send the session token (and cookie) so the backend can invalidate THIS
        // session server-side. Best-effort: a network failure must not block the
        // local sign-out that follows in the click handler.
        try
        {
            await fetch(`${apiUrl}/discord/logout`, {
                method: "POST",
                mode: 'cors',
                credentials: 'include',
                headers: token ? { Authorization: `Bearer ${token}` } : undefined
            });
        }
        catch(e) {}
    },
    async GetUser()
    {
        const apiUrl = await Api.GetApiUrl();
        const token = this.GetSessionToken();

        const headers = {};
        if(token) headers['Authorization'] = `Bearer ${token}`;

        try
        {
            const response = await fetch(`${apiUrl}/discord/me`, { headers });
            if(!response.ok) throw new Error('Discord auth check failed');
            const data = await response.json();

            if(!data.success || !data.user) {
                return null;
            }

            cacheUser(data.user);
            const u = data.user;
            return new DiscordUser(u.id, u.username, u.global_name || u.globalName, u.avatar);
        }
        catch(e)
        {
            // Offline / transient failure: reuse the last confirmed identity instead of
            // making callers treat a dropped connection as a signed-out visitor.
            const cached = token ? readCachedUser() : null;
            if(cached)
            {
                return new DiscordUser(cached.id, cached.username, cached.globalName, cached.avatar);
            }
            throw e;
        }
    },

    // bot
    async GetClientId()
    {
        const data = await Api.GetDiscordConfig();
        return data.clientId;
    },

    // token
    GetSessionToken()
    {
        return localStorage.getItem('discord_session');
    },
    SetSessionToken(token)
    {
        localStorage.setItem('discord_session', token);
    },
    DeleteSessionToken()
    {
        localStorage.removeItem('discord_session');
        localStorage.removeItem('cache_discord_user');
        localStorage.removeItem('cache_bulk_info_timestamp');
        localStorage.removeItem(USER_CACHE_KEY);
    },

    // prompt
    _PromptDiscordApp(callback, options)
    {
        const opts = options || {};
        const previouslyFocused = document.activeElement;
        const previousBodyOverflow = document.body.style.overflow;
        let minCloseTime = 0;

        const overlay = LoginUI.mount();
        document.body.style.overflow = 'hidden';
        requestAnimationFrame(() => { overlay.classList.add('is-in'); });

        // Single teardown for scroll lock, key listener and focus restore. Called both from
        // closeOverlay() here and from _PollForToken's removeOverlay(), so cleanup happens no
        // matter which path tears the overlay down.
        window._discordOverlayCleanup = function ()
        {
            document.removeEventListener('keydown', onKeyDown);
            document.body.style.overflow = previousBodyOverflow;
            if(previouslyFocused && typeof previouslyFocused.focus === 'function')
            {
                try { previouslyFocused.focus(); } catch(e) {}
            }
            window._discordOverlayCleanup = null;
        };

        function closeOverlay()
        {
            window._discordLoginPopupOpen = false;
            if(window._discordOverlayCleanup) window._discordOverlayCleanup();
            overlay.classList.remove('is-in');
            setTimeout(() => overlay.remove(), 200);
        }

        function dismiss()
        {
            if(Date.now() < minCloseTime) return;
            // Closing the sheet abandons the attempt: stop any wait loop still running so a
            // late poll can't sign in after the user dismissed it.
            if(typeof window._discordStopPolling === 'function') { try { window._discordStopPolling(); } catch(e) {} }
            callback(null);
            closeOverlay();
        }

        function onKeyDown(e)
        {
            if(e.key === 'Escape' && Date.now() >= minCloseTime) dismiss();
        }
        document.addEventListener('keydown', onKeyDown);

        overlay.onclick = (e) => {
            if(e.target === overlay) dismiss();
        };

        const closeBtn = overlay.querySelector('#discord-app-close');
        if(closeBtn) closeBtn.onclick = dismiss;

        // Expose a helper so LoginPopup's fallback can still force-close if needed.
        window._discordForceCloseOverlay = closeOverlay;

        let picked = opts.method === 'browser' || opts.method === 'code' ? opts.method : 'app';
        LoginUI.choose({
            method: picked,
            onPick: (m) => { picked = m; },
            onContinue: () => emit(picked)
        });
        // Focus the primary action so Enter/Space work immediately.
        const continueBtn = overlay.querySelector('#dlp-continue');
        if(continueBtn && !opts.autoStart) LoginUI.focus(continueBtn);

        function emit(choice)
        {
            // Launching the desktop app reserves a moment so a stray click can't dismiss it.
            if(choice === 'app') minCloseTime = Date.now() + 1500;
            callback(choice);
        }
        if(opts.autoStart) emit(picked);
    },

    // window
    async LoginPopup(preferredMethod, autoStart)
    {
        if(window._discordLoginPopupOpen) return;
        window._discordLoginPopupOpen = true;

        // Fetch critical config. If it fails we STILL open the chooser overlay so the
        // click always produces visible feedback – the old early-return here was the
        // classic "click does nothing" bug when the backend hiccupped and the flag
        // reset silently with only a toast (or no toast if Notify hadn't loaded).
        let apiUrl, clientId;
        let configOk = true;
        try
        {
            apiUrl = await Api.GetApiUrl();
            clientId = await this.GetClientId();
            if(!apiUrl || !clientId) throw new Error('missing config');
        }
        catch(e)
        {
            configOk = false;
            // Try one more time for apiUrl so we at least have a fallback origin
            try { if(!apiUrl) apiUrl = await Api.GetApiUrl(); } catch(_) {}
            if(!apiUrl) apiUrl = 'https://backend.projectsheldon.me';
            if(!clientId) { try { clientId = await this.GetClientId(); } catch(_) {} }
        }

        const redirectUri = encodeURIComponent(`${String(apiUrl||'https://backend.projectsheldon.me').replace(/\/+$/, '')}/discord/callback`);
        const scope = "identify";
        const origin = window.location.origin;

        // Mint a login nonce and stash it in localStorage. The hash-token receiver below
        // requires this flag to exist before accepting `#discord_token=…`. Without it,
        // an attacker-sent link like `?…#discord_token=THEIR_TOKEN` can't plant a session
        // (session fixation). Cleared after use or on TTL.
        try {
            localStorage.setItem('discord_login_pending', String(Date.now()));
        } catch(e) {}

        let authCode = '';
        let localMode = false;
        try
        {
            const res = await fetch(`${apiUrl}/discord/init-auth?origin=${encodeURIComponent(origin)}`);
            const data = await res.json();
            if(data.ok) authCode = data.code;
            localMode = data.local === true;
        } catch(e) {}

        const oauthUrl = `https://discord.com/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}&state=${encodeURIComponent(origin)}`;
        const discordAppUrl = `discord://discord.com/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}&state=${encodeURIComponent(authCode)}`;

        // Throw the overlay away and start over (fresh auth code + fresh overlay). Any
        // wait engine still running is stopped first so it can't write into the new one.
        const closeForRestart = () =>
        {
            if(typeof window._discordStopPolling === 'function') { try { window._discordStopPolling(); } catch(e) {} }
            if(window._discordForceCloseOverlay) window._discordForceCloseOverlay();
            else
            {
                const o = document.querySelector('#discord-app-overlay');
                if(o) o.remove();
                window._discordLoginPopupOpen = false;
            }
        };
        const restart = (method, auto) =>
        {
            closeForRestart();
            DiscordAuth.LoginPopup(method, auto);
        };

        // Browser popup flow: open Discord in a popup and wait for the token. Separate so
        // code entry can hand off to it when the app isn't installed or a code won't verify.
        const startBrowserFlow = () =>
        {
            const modal = document.querySelector('#discord-app-modal');
            if(!modal) return;
            let popupRef = null;

            const openPopup = () =>
            {
                const p = window.open(oauthUrl, 'sheldon_discord_auth', 'popup=1,width=480,height=700');
                if(!p)
                {
                    // Popup blocked – fall back to navigating this tab, but warn first.
                    if(typeof Notify !== 'undefined') Notify(T('auth.toast.popupBlocked', 'Popup blocked – redirecting this tab to Discord.'), 'warning', 4000);
                    setTimeout(() => { window.location.href = oauthUrl; }, 600);
                    return null;
                }
                return p;
            };

            LoginUI.wait({
                headingKey: 'auth.wait.browser.heading',
                heading: 'Approve in the popup.',
                subKey: 'auth.wait.updates.sub',
                sub: 'This screen updates on its own.',
                actions: [
                    { id: 'browser-popup-retry', labelKey: 'auth.wait.browser.reopen', label: 'Re-open popup', variant: 'outline', onClick: () => {
                        popupRef = openPopup();
                        const btn = document.querySelector('#browser-popup-retry');
                        if(popupRef && btn)
                        {
                            btn.textContent = T('auth.wait.browser.opened', 'Popup opened');
                            setTimeout(() => { if(btn.isConnected) btn.textContent = T('auth.wait.browser.reopen', 'Re-open popup'); }, 2000);
                        }
                    } },
                    { id: 'browser-cancel', labelKey: 'auth.cancel', label: 'Cancel', variant: 'ghost', onClick: () => {
                        try { if(popupRef && !popupRef.closed) popupRef.close(); } catch(e) {}
                        if(typeof window._discordStopPolling === 'function') window._discordStopPolling();
                        if(window._discordForceCloseOverlay) window._discordForceCloseOverlay();
                        else { const o = document.querySelector('#discord-app-overlay'); if(o) { o.remove(); window._discordLoginPopupOpen = false; } }
                    } }
                ]
            });
            popupRef = openPopup();

            // Browser flow completes via hash/postMessage (state is the return URL, not the
            // 6-char code), so we don't poll poll-auth with authCode here – that only
            // spammed the backend with pending checks that could never succeed and hit
            // the rate limit. Just wait for the token to appear via the hash listener.
            // Hand the poller a getter so a popup re-opened from the wait screen is the
            // one closed on success or failure.
            DiscordAuth._PollForToken(oauthUrl, null, apiUrl, () => popupRef);
        };

        // Manual code verification. Shared by the Code method and the app flow's
        // "Type a code instead" fallback. Resolves `{ status, message }` for the code
        // screen's hint; success/cancel go through the active wait engine.
        let lastSubmit = 0;
        // status + key/fallback: the code screen translates the message with T()
        // and keeps the key so a re-render (language switch) can refresh it.
        const verdict = (status, key, fallback) => ({ status: status, key: key, fb: fallback, message: T(key, fallback) });
        const verifyCode = async (raw) =>
        {
            if(Date.now() - lastSubmit < 1200) return verdict('info', 'auth.code.hint.wait', 'Wait a moment before trying again.');
            lastSubmit = Date.now();
            try
            {
                const res = await fetch(`${apiUrl}/discord/poll-auth?code=${encodeURIComponent(raw)}`);
                const is429 = res.status === 429;
                const data = await res.json().catch(() => ({}));
                if(data.ok && data.status === 'success')
                {
                    if(window._resolveAuthPoll) window._resolveAuthPoll(data.token);
                    return verdict('ok', 'auth.code.hint.accepted', 'Code accepted – signing you in…');
                }
                if(data.ok && data.status === 'error')
                {
                    if(window._resolveAuthPoll) { window._resolveAuthPoll(null, 'auth.error.cancelled.retrySub', 'You cancelled the Discord authorization. Try again.'); return { status: 'ok', message: '' }; }
                    return verdict('error', 'auth.code.hint.cancelledShort', 'Login was cancelled.');
                }
                if(data.status === 'pending') return verdict('info', 'auth.code.hint.pending', 'Code not ready yet – finish authorizing in the other tab, then try again.');
                if(data.status === 'rate_limited' || is429)
                {
                    if(typeof Notify !== 'undefined') Notify(T('auth.toast.tooManyShort', 'Too many attempts – wait a moment.'), 'warning', 3000);
                    return verdict('info', 'auth.code.hint.rateLimited', 'Too many attempts – wait 30s and try again.');
                }
                if(data.status === 'expired')
                {
                    if(typeof Notify !== 'undefined') Notify(T('auth.toast.codeExpired', 'That code expired. Start login again.'), 'error', 3000);
                    return verdict('error', 'auth.code.hint.expired', 'That code expired. Try again or use the browser.');
                }
                return verdict('error', 'auth.code.hint.invalid', 'Invalid code. Check and try again.');
            }
            catch(e) { return verdict('error', 'auth.error.network', 'Network error – try again.'); }
        };

        const renderCode = (initialHint) =>
        {
            LoginUI.code({
                initialHint: initialHint || '',
                verify: verifyCode,
                onUseBrowser: () =>
                {
                    if(typeof window._discordStopPolling === 'function') window._discordStopPolling();
                    startBrowserFlow();
                }
            });
        };

        // App flow: try the discord:// deep link, wait for the approval, and keep the
        // typed-code fallback one tap away in case a browser tab shows the code instead.
        const startAppFlow = () =>
        {
            const launchApp = () =>
            {
                const a = document.createElement('a');
                a.href = discordAppUrl;
                a.style.display = 'none';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            };

            LoginUI.wait({
                headingKey: 'auth.wait.app.heading',
                heading: 'Approve in the app.',
                subKey: 'auth.wait.updates.sub',
                sub: 'This screen updates on its own.',
                actions: [
                    { id: 'app-popup-retry', labelKey: 'auth.wait.app.reopen', label: 'Re-open app', variant: 'outline', onClick: launchApp },
                    { id: 'app-type-code', labelKey: 'auth.wait.app.typeCode', label: 'Type a code instead', variant: 'ghost', onClick: () => renderCode() }
                ],
                links: [
                    { id: 'app-use-browser', labelKey: 'auth.useBrowser', label: 'Use Browser', variant: 'ghost', onClick: () => {
                        if(typeof window._discordStopPolling === 'function') window._discordStopPolling();
                        startBrowserFlow();
                    } }
                ]
            });
            launchApp();
            DiscordAuth._PollForToken(oauthUrl, authCode, apiUrl);
        };

        // The chooser picks exactly one method; this hands it to the matching flow once.
        let started = false;
        const begin = (choice) =>
        {
            if(started) return;
            if(choice !== 'app' && choice !== 'browser' && choice !== 'code') return;
            started = true;

            // Local mode ("npm run local"): the backend has already marked this login code
            // as done with the seeded local-owner session. Finish through the normal poll
            // instead of launching discord:// or opening Discord – there is nothing to
            // authorize, and the outbound token exchange is blocked by design.
            if(localMode && authCode)
            {
                LoginUI.wait({
                    headingKey: 'auth.wait.local.heading',
                    heading: 'Signing you in…',
                    subKey: 'auth.wait.local.sub',
                    sub: 'Local mode – no Discord authorization needed.'
                });
                try { DiscordAuth.DeleteSessionToken(); } catch(e) {}
                DiscordAuth._PollForToken(oauthUrl, authCode, apiUrl);
                return;
            }

            if(!configOk || !clientId)
            {
                LoginUI.error({
                    titleKey: 'auth.error.loginUnavailable.title',
                    title: 'Login unavailable.',
                    subKey: 'auth.error.loginUnavailable.sub',
                    sub: 'Could not reach the login server. Check your connection and try again.',
                    primary: { id: 'cfg-retry', labelKey: 'auth.tryAgain', label: 'Try again', variant: 'primary', onClick: () => restart() },
                    secondary: { id: 'cfg-close', labelKey: 'auth.close', label: 'Close', variant: 'outline', onClick: closeForRestart }
                });
                return;
            }

            if(choice === 'browser')
            {
                startBrowserFlow();
                return;
            }

            if(!authCode)
            {
                // Without the server-issued nonce the app deep link and a typed code can
                // never be verified. Say so and offer the browser flow, which may still work.
                LoginUI.error({
                    titleKey: 'auth.error.signinUnavailable.title',
                    title: 'Sign-in unavailable.',
                    subKey: 'auth.error.signinUnavailable.sub',
                    sub: 'Could not reach the authentication server. The browser method may still work.',
                    primary: { id: 'auth-unavailable-browser', labelKey: 'auth.useBrowser', label: 'Use Browser', variant: 'primary', onClick: () => startBrowserFlow() },
                    secondary: { id: 'auth-unavailable-close', labelKey: 'auth.close', label: 'Close', variant: 'outline', onClick: closeForRestart }
                });
                return;
            }

            if(choice === 'code')
            {
                // Manual code entry launches nothing. The visitor already has a code from a
                // Discord approval (for example the tab the desktop app opened). The wait
                // engine runs without polling this popup's unused nonce, so a typed code
                // still settles through the same verify + session checks.
                DiscordAuth._PollForToken(oauthUrl, null, apiUrl);
                renderCode();
                return;
            }

            startAppFlow();
        };

        this._PromptDiscordApp(function (choice) {
            if(choice === null)
            {
                // User dismissed the chooser (ESC / click outside) – ensure flag is cleared.
                window._discordLoginPopupOpen = false;
                window._quickLoginCancelled = true;
                if(window._discordOverlayCleanup) window._discordOverlayCleanup();
                return;
            }
            begin(choice);
        }, { method: preferredMethod, autoStart: !!autoStart });
    },

    async _PollForToken(fallbackOauthUrl, authCode, apiUrl, popupRef)
    {
        await new Promise(resolve =>
        {
            // We only tear the overlay down once the backend CONFIRMS a real session. Any
            // other outcome (cancelled, expired, unconfirmed, timed out) keeps the overlay
            // open so the user can retry or finish via the code – we never auto-dismiss or
            // navigate them away.
            let settled = false;
            let verifying = false;
            let attempt = 0;
            let pollTimer = null;
            let fallbackTimer = null;
            let rateLimitedUntil = 0;

            // popupRef may be a getter (the browser flow re-opens the popup), so resolve it
            // at close time instead of trusting the reference captured at the start.
            const currentPopup = () => { try { return typeof popupRef === 'function' ? popupRef() : popupRef; } catch(e) { return null; } };
            const closePopup = () => { try { const p = currentPopup(); if(p && !p.closed) p.close(); } catch(e) {} };

            function cleanup()
            {
                if(pollTimer) clearTimeout(pollTimer);
                if(fallbackTimer) clearTimeout(fallbackTimer);
                pollTimer = null; fallbackTimer = null;
                window._resolveAuthPoll = null;
                window._discordStopPolling = null;
            }

            function removeOverlay(delay)
            {
                window._discordLoginPopupOpen = false;
                const o = document.querySelector('#discord-app-overlay');
                const finish = () =>
                {
                    if(window._discordOverlayCleanup) window._discordOverlayCleanup();
                    if(!o) return;
                    o.classList.remove('is-in');
                    setTimeout(() => o.remove(), 200);
                };
                if(delay > 0) setTimeout(finish, delay);
                else
                {
                    if(window._discordOverlayCleanup) window._discordOverlayCleanup();
                    if(o) o.remove();
                }
            }

            // Not logged in: keep the overlay up with retry + browser options so the user
            // is never stuck (the X and Escape still close it). Copy is passed as
            // key + English fallback so the error screen can re-translate on demand.
            function keepOpen(titleKey, title, subKey, sub, eyebrowKey, eyebrow)
            {
                if(settled) return;
                cleanup();
                // If polling was started from the browser popup, try to close that popup too.
                closePopup();
                const modal = document.querySelector('#discord-app-modal');
                if(!modal) { resolve(); return; }

                const restart = (method, auto) =>
                {
                    removeOverlay(0);
                    resolve();
                    DiscordAuth.LoginPopup(method, auto);
                };
                const spec = {
                    titleKey: titleKey,
                    title: title,
                    subKey: subKey,
                    sub: sub,
                    primary: { id: 'discord-retry-btn', labelKey: 'auth.tryAgain', label: 'Try again', variant: 'primary', onClick: () => restart() },
                    secondary: { id: 'discord-use-browser-btn', labelKey: 'auth.useBrowser', label: 'Use Browser', variant: 'outline', onClick: () => restart('browser', true) }
                };
                if(eyebrowKey || eyebrow) { spec.eyebrowKey = eyebrowKey || ''; spec.eyebrow = eyebrow || ''; }
                LoginUI.error(spec);
            }

            // Confirm the session with /discord/me before closing. If it doesn't check out,
            // keep the overlay open rather than closing on a token we can't trust.
            async function tryFinish(token)
            {
                if(settled || verifying) return;
                verifying = true;
                try
                {
                    if(token) DiscordAuth.SetSessionToken(token);

                    let loggedIn = false;
                    try { loggedIn = await CheckAuthStatus(); } catch(e) { loggedIn = false; }

                    if(!loggedIn)
                    {
                        if(token) DiscordAuth.DeleteSessionToken();
                        keepOpen('auth.error.loginFailed.title', 'Login failed', 'auth.error.loginFailed.sub', 'We could not confirm your login. Please try again.');
                        return;
                    }

                    settled = true;
                    cleanup();
                    closePopup();
                    const modal = document.querySelector('#discord-app-modal');
                    if(modal)
                    {
                        const u = DiscordAuth.currentUser;
                        LoginUI.success({
                            name: (u && (u.globalName || u.username)) || '',
                            onOpen: () =>
                            {
                                removeOverlay(0);
                                resolve();
                                try { window.location.href = '/dashboard/'; } catch(e) {}
                            }
                        });
                    }
                    removeOverlay(1100);
                    resolve();
                }
                finally { verifying = false; }
            }

            // Resolver used by the manual code-entry Submit button. A failure carries
            // a key + English fallback so the error screen can relocalize itself.
            window._resolveAuthPoll = function (token, errorKey, errorFb)
            {
                if(token) tryFinish(token);
                else keepOpen('auth.error.cancelled.title', 'Login cancelled', errorKey || 'auth.error.notLoggedIn.sub', errorFb || 'You are not logged in yet. Try again.');
            };

            // Lets an in-place view switch (app -> browser, code -> browser) abandon this
            // wait without closing the overlay or clearing the "popup open" flag.
            window._discordStopPolling = function ()
            {
                if(settled) return;
                settled = true;
                cleanup();
            };

            // Adaptive polling with backoff. Starts at ~1.2s and grows to 4s, so we don't
            // hammer the backend. If the server returns 429 we back off much longer.
            async function doPoll()
            {
                if(settled || verifying) { schedule(); return; }

                // Respect server-requested backoff.
                if(Date.now() < rateLimitedUntil)
                {
                    schedule(rateLimitedUntil - Date.now() + 400);
                    return;
                }

                // If the hash receiver already dropped a token into localStorage (popup
                // redirect fallback), consume it immediately – don't wait for the poll.
                const existing = DiscordAuth.GetSessionToken();
                if(existing)
                {
                    // Only auto-finish if we weren't already logged in – avoids re-verifying
                    // in a tight loop after a successful tryFinish that already set the token.
                    // Check whether currentUser is still null; if so, we need to verify.
                    if(!DiscordAuth.currentUser)
                    {
                        await tryFinish(existing);
                        if(settled) return;
                    }
                    // Already logged in – we are done, but keep the timer to avoid spamming.
                    schedule(5000);
                    return;
                }

                if(authCode)
                {
                    try
                    {
                        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
                        const t = controller ? setTimeout(()=>controller.abort(), 8000) : null;
                        const res = await fetch(`${apiUrl}/discord/poll-auth?code=${encodeURIComponent(authCode)}`, { signal: controller ? controller.signal : undefined });
                        if(t) clearTimeout(t);
                        if(res.status === 429)
                        {
                            const d429 = await res.json().catch(()=>({}));
                            rateLimitedUntil = Date.now() + ((d429.retry_after || 30) * 1000);
                            if(typeof Notify !== 'undefined') Notify(T('auth.toast.tooManyChecks', 'Too many checks – slowing down for a moment.'), 'warning', 3000);
                            schedule(8000);
                            return;
                        }
                        const data = await res.json().catch(()=> ({}));
                        if(data.ok && data.status === 'success') { await tryFinish(data.token); return; }
                        if(data.ok && data.status === 'error') { keepOpen('auth.error.cancelled.title', 'Login cancelled', 'auth.error.cancelled.sub', 'You cancelled the Discord authorization.'); return; }
                        if(data.status === 'expired') { keepOpen('auth.error.codeExpired.title', 'Code expired', 'auth.error.codeExpired.sub', 'That login code expired. Please try again.'); return; }
                        if(data.status === 'rate_limited') { rateLimitedUntil = Date.now() + 30000; if(typeof Notify !== 'undefined') Notify(T('auth.toast.tooManyShort', 'Too many attempts – wait a moment.'), 'warning', 3000); schedule(8000); return; }
                        // pending => continue with backoff
                    } catch(e) {
                        // Network hiccup: don't treat as fatal, just back off and retry.
                        if(e && e.name === 'AbortError') { /* timeout – retry */ }
                    }
                }

                try
                {
                    const err = localStorage.getItem('discord_error');
                    if(err)
                    {
                        localStorage.removeItem('discord_error');
                        keepOpen('auth.error.cancelled.title', 'Login cancelled', 'auth.error.cancelled.sub', 'You cancelled the Discord authorization.');
                        return;
                    }
                } catch(e) {}

                schedule();
            }

            function schedule(delayOverride)
            {
                if(settled) return;
                attempt++;
                let delay = delayOverride != null ? delayOverride : Math.min(1200 + attempt * 280, 4000);
                if(Date.now() < rateLimitedUntil) delay = Math.max(delay, 6000);
                pollTimer = setTimeout(doPoll, delay);
            }

            // Kick off first poll after a short delay so the user sees the screen first.
            pollTimer = setTimeout(doPoll, 1100);

            // Also watch hash changes (popup redirect fallback may land here via hash).
            const onHash = () => {
                if(settled || verifying) return;
                const h = window.location.hash;
                if(h.startsWith('#discord_token=')) {
                    const tok = decodeURIComponent(h.substring('#discord_token='.length));
                    if(tok) {
                        // Consume the token out of the URL so a reload can't re-plant it.
                        try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch(e) {}
                        try { localStorage.removeItem('discord_login_pending'); } catch(e) {}
                        tryFinish(tok);
                    }
                }
            };
            window.addEventListener('hashchange', onHash);

            // Wrap cleanup to also remove hash listener
            const origCleanup = cleanup;
            cleanup = function () { window.removeEventListener('hashchange', onHash); origCleanup(); };

            // Safety net: after the code's server-side lifetime, stop polling but KEEP the
            // overlay with a retry. We deliberately do NOT redirect the user anywhere.
            fallbackTimer = setTimeout(() =>
            {
                keepOpen('auth.error.stillWaiting.title', 'Still waiting…', 'auth.error.stillWaiting.sub', 'Finish in Discord, or try again. The code expires after 5 minutes.', 'auth.error.stillWaiting.eyebrow', 'STILL WAITING');
            }, 300000);
        });

        CheckAuthStatus();
    },

    // Quick login: this device shows a QR + short code, the phone approves,
    // this tab polls /discord/quick-status until it can claim the session.
    // Link mode (direction B, caller already logged in): the start call carries
    // this browser's sessionToken so the row is pre-bound to my account, and
    // the other browser claims straight in – no approval step. The minter's
    // poll ends when the row flips to consumed (claimed on the new device).
    // Everything rendered here comes from the server, so all of it goes
    // through textContent/createElement – never innerHTML with live data.
    async LinkNewDevice()
    {
        const apiUrl = await Api.GetApiUrl();
        // The topbar menu calls this directly with no chooser overlay open, so
        // #discord-app-modal does not exist and _QuickLogin used to return
        // silently – the classic "button does nothing" bug. Mint the same
        // overlay _PromptDiscordApp uses so the QR flow always has a host.
        if(!document.querySelector('#discord-app-modal'))
        {
            const previouslyFocused = document.activeElement;
            const previousBodyOverflow = document.body.style.overflow;
            const overlay = document.createElement('div');
            overlay.id = 'discord-app-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-labelledby', 'discord-app-title');
            overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.72);backdrop-filter:blur(4px);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;transition:opacity 0.2s ease;opacity:0;';
            const modal = document.createElement('div');
            modal.id = 'discord-app-modal';
            modal.style.cssText = 'position:relative;background:rgba(20,20,20,0.98);border:1px solid rgba(255,255,255,0.12);border-radius:20px;padding:32px;max-width:400px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.6);transform:scale(0.96);transition:transform 0.2s cubic-bezier(0.16,1,0.3,1);';
            overlay.appendChild(modal);
            document.body.appendChild(overlay);
            document.body.style.overflow = 'hidden';
            requestAnimationFrame(() => {
                overlay.style.opacity = '1';
                modal.style.transform = 'scale(1)';
            });
            window._discordOverlayCleanup = function ()
            {
                document.removeEventListener('keydown', onKeyDown);
                document.body.style.overflow = previousBodyOverflow;
                if(previouslyFocused && typeof previouslyFocused.focus === 'function')
                {
                    try { previouslyFocused.focus(); } catch(e) {}
                }
                window._discordOverlayCleanup = null;
            };
            function onKeyDown(e)
            {
                if(e.key === 'Escape')
                {
                    window._quickLoginCancelled = true;
                    window._discordLoginPopupOpen = false;
                    if(window._discordOverlayCleanup) window._discordOverlayCleanup();
                    overlay.remove();
                }
            }
            document.addEventListener('keydown', onKeyDown);
            overlay.onclick = (e) => {
                if(e.target === overlay)
                {
                    window._quickLoginCancelled = true;
                    window._discordLoginPopupOpen = false;
                    if(window._discordOverlayCleanup) window._discordOverlayCleanup();
                    overlay.remove();
                }
            };
            window._discordLoginPopupOpen = true;
        }
        return DiscordAuth._QuickLogin(apiUrl, true);
    },
    // Single mint path for quick-login rows. Both the modal flow (_QuickLogin)
    // and the dashboard link card call this – the server is the only minter,
    // there is no forked copy. Link mode pre-binds the row to this browser's
    // session so the new device claims straight in.
    async MintLinkRow(apiUrl, linkMode)
    {
        let fp = null;
        try { fp = localStorage.getItem('sheldon_fp'); } catch(e) {}
        const startBody = fp ? { device_id: fp } : {};
        const startHeaders = { 'Content-Type': 'application/json' };
        // Link mode proves the minter at mint time – without this the row
        // stays an approval-type row and the new device cannot claim it.
        if(linkMode)
        {
            try
            {
                const t = DiscordAuth.GetSessionToken();
                if(t)
                {
                    startBody.sessionToken = t;
                    startHeaders.Authorization = 'Bearer ' + t;
                }
            } catch(e) {}
        }
        const res = await fetch(`${apiUrl}/discord/quick-start`, {
            method: 'POST',
            headers: startHeaders,
            body: JSON.stringify(startBody)
        });
        const start = await res.json().catch(() => ({}));
        return { status: res.status, start };
    },
    async _QuickLogin(apiUrl, linkMode)
    {
        window._quickLoginCancelled = false;
        const modal = document.querySelector('#discord-app-modal');
        if(!modal) { window._discordLoginPopupOpen = false; return; }
        modal.dataset.quick = '1';
        // The overlay is now owned by the quick-login painter, not LoginUI._last.
        LoginUI._last = null;

        const alive = () => !window._quickLoginCancelled
            && document.body.contains(modal)
            && modal.dataset.quick === '1';

        let pollTimer = null;
        let countTimer = null;
        const stopTimers = () => {
            if(pollTimer) clearTimeout(pollTimer);
            if(countTimer) clearInterval(countTimer);
            pollTimer = null; countTimer = null;
        };

        function closeAll()
        {
            stopTimers();
            quickRetranslate = null;
            window._quickLoginCancelled = true;
            window._discordLoginPopupOpen = false;
            if(window._discordOverlayCleanup) window._discordOverlayCleanup();
            const o = document.querySelector('#discord-app-overlay');
            if(o) o.remove();
        }

        function paintLoading()
        {
            modal.innerHTML = '';
            const spin = document.createElement('div');
            spin.style.cssText = 'width:42px;height:42px;margin:0 auto 14px;border:3px solid rgba(255,255,255,0.12);border-top-color:#c7b18f;border-radius:50%;animation:discordSpin 0.7s linear infinite;';
            modal.appendChild(spin);
            const t = document.createElement('h3');
            t.style.cssText = 'color:white;font-size:17px;margin:0 0 6px;';
            t.textContent = T('auth.quick.preparing', 'Preparing quick login…');
            modal.appendChild(t);
            quickRetranslate = () => { t.textContent = T('auth.quick.preparing', 'Preparing quick login…'); };
        }

        function paintError(msgKey, msgFallback)
        {
            if(!alive()) return;
            stopTimers();
            modal.innerHTML = '';
            const t = document.createElement('h3');
            t.style.cssText = 'color:#ef4444;font-size:17px;margin:0 0 8px;';
            t.textContent = T('auth.quick.unavailable', 'Quick login unavailable');
            modal.appendChild(t);
            const p = document.createElement('p');
            p.style.cssText = 'color:rgba(255,255,255,0.6);font-size:13px;margin:0 0 16px;';
            p.textContent = T(msgKey, msgFallback);
            modal.appendChild(p);
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;gap:10px;';
            modal.appendChild(row);
            const retry = document.createElement('button');
            retry.textContent = T('auth.quick.tryAgain', 'Try Again');
            retry.style.cssText = 'flex:1;background:#5865F2;color:white;border:none;border-radius:8px;padding:10px;font-weight:700;cursor:pointer;';
            row.appendChild(retry);
            const close = document.createElement('button');
            close.textContent = T('auth.close', 'Close');
            close.style.cssText = 'flex:1;background:rgba(255,255,255,0.08);color:white;border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:10px;cursor:pointer;';
            row.appendChild(close);
            retry.onclick = () => { DiscordAuth._QuickLogin(apiUrl, linkMode); };
            close.onclick = () => closeAll();
            quickRetranslate = () => {
                t.textContent = T('auth.quick.unavailable', 'Quick login unavailable');
                p.textContent = T(msgKey, msgFallback);
                retry.textContent = T('auth.quick.tryAgain', 'Try Again');
                close.textContent = T('auth.close', 'Close');
            };
        }

        function paintEnd(titleKey, titleFallback, subKey, subFallback, ok)
        {
            if(!alive()) return;
            stopTimers();
            modal.innerHTML = '';
            const t = document.createElement('h3');
            t.style.cssText = `color:${ok ? '#22c55e' : '#ef4444'};font-size:18px;margin:0 0 8px;`;
            t.textContent = T(titleKey, titleFallback);
            modal.appendChild(t);
            const p = document.createElement('p');
            p.style.cssText = 'color:rgba(255,255,255,0.6);font-size:13px;margin:0 0 20px;';
            p.textContent = T(subKey, subFallback);
            modal.appendChild(p);
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;gap:12px;';
            modal.appendChild(row);
            const retry = document.createElement('button');
            retry.textContent = T('auth.quick.tryAgain', 'Try Again');
            retry.style.cssText = 'flex:1;background:#5865F2;color:white;border:none;border-radius:8px;padding:10px 16px;font-size:14px;font-weight:bold;cursor:pointer;';
            row.appendChild(retry);
            const close = document.createElement('button');
            close.textContent = T('auth.close', 'Close');
            close.style.cssText = 'flex:1;background:rgba(255,255,255,0.1);color:white;border:none;border-radius:8px;padding:10px 16px;font-size:14px;cursor:pointer;';
            row.appendChild(close);
            retry.onclick = () => { DiscordAuth._QuickLogin(apiUrl, linkMode); };
            close.onclick = () => closeAll();
            quickRetranslate = () => {
                t.textContent = T(titleKey, titleFallback);
                p.textContent = T(subKey, subFallback);
                retry.textContent = T('auth.quick.tryAgain', 'Try Again');
                close.textContent = T('auth.close', 'Close');
            };
        }

        paintLoading();

        let start = null;
        try
        {
            const minted = await DiscordAuth.MintLinkRow(apiUrl, linkMode);
            start = minted.start;
            if(minted.status === 429) { paintError('auth.quick.tooMany', 'Too many quick logins – wait a while and try again.'); return; }
        }
        catch(e) { start = null; }
        if(!alive()) return;
        if(!start || !start.ok || typeof start.qr_url !== 'string' || typeof start.user_code !== 'string' || typeof start.device_token !== 'string')
        {
            paintError('auth.quick.unreachable', 'Could not reach the login server. Check your connection and try again.');
            return;
        }

        modal.innerHTML = '';
        const title = document.createElement('h3');
        title.style.cssText = 'color:white;font-size:18px;margin:0 0 4px;';
        const titleKey = linkMode ? 'auth.quick.linkTitle' : 'auth.quick.title';
        const titleFb = linkMode ? 'Link new device' : 'Quick login';
        title.textContent = T(titleKey, titleFb);
        modal.appendChild(title);
        const sub = document.createElement('p');
        sub.style.cssText = 'color:rgba(255,255,255,0.55);font-size:13px;margin:0 0 14px;';
        // The bound flag is server-authoritative: when the mint fell back to an
        // approval row (dead session), say so instead of promising a claim.
        const boundRow = !!start.bound;
        const subKey = linkMode
            ? (boundRow ? 'auth.quick.link.boundSub' : 'auth.quick.link.unboundSub')
            : 'auth.quick.phoneSub';
        const subFb = linkMode
            ? (boundRow
                ? 'On the new device, scan the code – the PIN fills in by itself, one tap signs it in as you.'
                : 'Session check failed – this code needs phone approval instead.')
            : 'Scan with your phone, then approve on it.';
        sub.textContent = T(subKey, subFb);
        modal.appendChild(sub);

        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'border-radius:12px;margin:0 auto 12px;display:block;';
        modal.appendChild(canvas);
        // The QR lib is a dynamic import on purpose: if it ever fails to load,
        // the typed code below still completes the login – the button never dies.
        try
        {
            const qr = await import('../util/qrcode.js');
            if(alive()) qr.drawQRCode(canvas, start.qr_url, { scale: 5 });
        }
        catch(e) { canvas.style.display = 'none'; }

        const code = document.createElement('div');
        code.style.cssText = 'font-family:ui-monospace,monospace;font-size:30px;font-weight:800;letter-spacing:6px;color:#c7b18f;margin:0 0 4px;';
        code.textContent = start.user_code;
        modal.appendChild(code);
        const codeHint = document.createElement('p');
        codeHint.style.cssText = 'color:rgba(255,255,255,0.45);font-size:12px;margin:0 0 10px;';
        const codeHintKey = linkMode ? 'auth.quick.link.codeHint' : 'auth.quick.codeHint';
        const codeHintFb = linkMode
            ? 'Scan this on the new device – the PIN fills in by itself.'
            : 'Scan this with your phone – the PIN fills in by itself.';
        codeHint.textContent = T(codeHintKey, codeHintFb);
        modal.appendChild(codeHint);

        const count = document.createElement('p');
        count.style.cssText = 'color:rgba(255,255,255,0.55);font-size:13px;margin:0 0 14px;font-variant-numeric:tabular-nums;';
        modal.appendChild(count);
        const cancel = document.createElement('button');
        cancel.textContent = T('auth.cancel', 'Cancel');
        cancel.style.cssText = 'width:100%;background:transparent;border:1px solid rgba(255,255,255,0.12);color:rgba(255,255,255,0.7);border-radius:8px;padding:10px;font-size:13px;cursor:pointer;';
        modal.appendChild(cancel);
        cancel.onclick = () => closeAll();

        function fmtLeft()
        {
            const s = Math.max(0, Math.ceil((Number(start.expires_at) - Date.now()) / 1000));
            return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        }
        quickRetranslate = () => {
            title.textContent = T(titleKey, titleFb);
            sub.textContent = T(subKey, subFb);
            codeHint.textContent = T(codeHintKey, codeHintFb);
            cancel.textContent = T('auth.cancel', 'Cancel');
            count.textContent = T('auth.quick.expires', 'Code expires in {time}', { time: fmtLeft() });
        };
        count.textContent = T('auth.quick.expires', 'Code expires in {time}', { time: fmtLeft() });
        countTimer = setInterval(() =>
        {
            if(!alive()) { stopTimers(); return; }
            if(Date.now() >= Number(start.expires_at))
            {
                paintEnd('auth.quick.expired.title', 'Code expired', 'auth.quick.expired.sub', 'That login code expired. Start again for a fresh one.', false);
                return;
            }
            count.textContent = T('auth.quick.expires', 'Code expires in {time}', { time: fmtLeft() });
        }, 1000);

        async function poll()
        {
            if(!alive()) { stopTimers(); return; }
            try
            {
                const res = await fetch(`${apiUrl}/discord/quick-status`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ device_token: start.device_token })
                });
                const data = await res.json().catch(() => ({}));
                if(!alive()) { stopTimers(); return; }
                if(data && data.ok && data.status === 'approved' && typeof data.sessionToken === 'string')
                {
                    stopTimers();
                    DiscordAuth.SetSessionToken(data.sessionToken);
                    modal.innerHTML = '';
                    const t = document.createElement('h3');
                    t.style.cssText = 'color:#22c55e;font-size:18px;margin:0 0 8px;';
                    t.textContent = T('auth.quick.success.title', 'Login Successful!');
                    modal.appendChild(t);
                    const p = document.createElement('p');
                    p.style.cssText = 'color:rgba(255,255,255,0.6);font-size:13px;margin:0;';
                    p.textContent = T('auth.quick.success.sub', 'You are now logged in.');
                    modal.appendChild(p);
                    quickRetranslate = () => {
                        t.textContent = T('auth.quick.success.title', 'Login Successful!');
                        p.textContent = T('auth.quick.success.sub', 'You are now logged in.');
                    };
                    if(typeof Notify !== 'undefined') Notify(T('auth.toast.loggedIn', 'Logged in – welcome back.'), 'success', 2500);
                    setTimeout(() => { try { location.reload(); } catch(e) {} }, 700);
                    window._discordLoginPopupOpen = false;
                    if(window._discordOverlayCleanup) window._discordOverlayCleanup();
                    return;
                }
                if(data && data.ok && data.status === 'denied')
                {
                    if(linkMode) paintEnd('auth.quick.declined.linkTitle', 'Link declined', 'auth.quick.declined.sub', 'The approval was declined on your phone.', false);
                    else paintEnd('auth.quick.declined.loginTitle', 'Login declined', 'auth.quick.declined.sub', 'The approval was declined on your phone.', false);
                    return;
                }
                // Link mode ends here: the new device claimed the row, so the
                // minter's poll sees consumed – that IS the success signal.
                if(linkMode && data && data.ok && data.status === 'consumed')
                {
                    stopTimers();
                    modal.innerHTML = '';
                    const t = document.createElement('h3');
                    t.style.cssText = 'color:#22c55e;font-size:18px;margin:0 0 8px;';
                    t.textContent = T('auth.quick.linked.title', 'Device linked');
                    modal.appendChild(t);
                    const p = document.createElement('p');
                    p.style.cssText = 'color:rgba(255,255,255,0.6);font-size:13px;margin:0;';
                    p.textContent = T('auth.quick.linked.sub', 'The new device is now signed in as you.');
                    modal.appendChild(p);
                    quickRetranslate = () => {
                        t.textContent = T('auth.quick.linked.title', 'Device linked');
                        p.textContent = T('auth.quick.linked.sub', 'The new device is now signed in as you.');
                    };
                    if(typeof Notify !== 'undefined') Notify(T('auth.toast.newDeviceLinked', 'New device linked.'), 'success', 2500);
                    setTimeout(() => closeAll(), 1600);
                    return;
                }
                if(data && data.ok && (data.status === 'expired' || data.status === 'consumed'))
                {
                    paintEnd('auth.quick.expired.title', 'Code expired', 'auth.quick.expired.sub', 'That login code expired. Start again for a fresh one.', false);
                    return;
                }
            }
            catch(e) { /* network hiccup – keep polling until the countdown ends */ }
            if(alive()) pollTimer = setTimeout(poll, 2000);
        }
        pollTimer = setTimeout(poll, 2000);
    }
};

window.DiscordAuth = DiscordAuth;

// Pick up token or error from URL hash (redirect fallback from callback.html)
(function () {
    const hash = window.location.hash;
    if(hash.startsWith('#discord_token='))
    {
        // Only accept a hash-delivered token if we recently opened the OAuth popup
        // ourselves. Without this pairing, anyone can craft
        //   https://projectsheldon.github.io/#discord_token=ATTACKER
        // send the victim, and they end up using the attacker's Discord session.
        // Nonce TTL: 15 min – plenty for a real OAuth round-trip.
        const pending = (() => { try { return Number(localStorage.getItem('discord_login_pending')) || 0; } catch(e) { return 0; } })();
        const NONCE_TTL_MS = 15 * 60 * 1000;
        const nonceValid = pending > 0 && (Date.now() - pending) < NONCE_TTL_MS;
        // Always clear the flag; a single hash-token consumes it.
        try { localStorage.removeItem('discord_login_pending'); } catch(e) {}

        if(!nonceValid) {
            history.replaceState(null, '', window.location.pathname + window.location.search);
            return;
        }
        const token = decodeURIComponent(hash.substring('#discord_token='.length));
        if(token)
        {
            DiscordAuth.SetSessionToken(token);
            history.replaceState(null, '', window.location.pathname + window.location.search);
            setTimeout(() =>
            {
                CheckAuthStatus();
                try { window.close(); } catch(e) {}
            }, 0);
        }
    }
    else if(hash.startsWith('#discord_error='))
    {
        const err = decodeURIComponent(hash.substring('#discord_error='.length));
        history.replaceState(null, '', window.location.pathname + window.location.search);
        try { localStorage.setItem('discord_error', err); } catch(e) {}
        try { localStorage.removeItem('discord_login_pending'); } catch(e) {}
        setTimeout(() =>
        {
            if(typeof Notify !== 'undefined') Notify(T('auth.error.cancelled.title', 'Login cancelled'), 'warning', 3000);
            try { window.close(); } catch(e) {}
        }, 500);
    }
})();

// Keep JS-written header labels (balance, sign-in button) in sync with the
// active language; data-i18n handles the static topbar copy.
function refreshHeaderCopy()
{
    try
    {
        const discordBtn = document.getElementById('discord-login-btn');
        if(discordBtn)
        {
            discordBtn.setAttribute('aria-label', T('nav.signin.aria', 'Sign in with Discord'));
            const loginTxt = discordBtn.querySelector('#discord-login-txt');
            if(loginTxt) loginTxt.textContent = T('nav.signin', 'Sign in');
        }
        const user = window.DiscordAuth && window.DiscordAuth.currentUser;
        if(user)
        {
            const amount = Number(user.balance || 0).toFixed(1);
            document.querySelectorAll('#user-profile-trigger .user-balance').forEach((el) =>
            {
                el.textContent = T('account.balance', 'Balance: {amount}', { amount: amount });
            });
        }
    }
    catch(e) {}
}

// Re-translate an open login overlay / quick-login sheet on language switches.
window.addEventListener('sheldon:lang', function ()
{
    try { refreshHeaderCopy(); } catch(e) {}
    try { if(LoginUI._last) LoginUI.rerender(); } catch(e) {}
    try { if(typeof quickRetranslate === 'function') quickRetranslate(); } catch(e) {}
    try { applyOverlayStrings(); } catch(e) {}
});

export { DiscordAuth, UpdateUI, DiscordUser };
