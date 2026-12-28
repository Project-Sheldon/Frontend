import Api from "../../util/backend.js";
import { Product, ProductsManager } from "../../payment/products/manager.js";
import { ensureChecksOrNotify } from "../../util/guard.js";

// Translate JS-rendered text. Falls back to the English literal while the
// language bundle is missing or a key is not defined yet, so a raw home.* key
// never reaches the page.
function T(key, fallback, vars) {
    try { return window.SheldonLang && SheldonLang.tf ? SheldonLang.tf(key, vars, fallback) : fallback; }
    catch (e) { return fallback; }
}

// Only run tab logic on homepage
const isHomepage = window.location.pathname === '/' || window.location.pathname.endsWith('/index.html');

if (isHomepage) {
    // tabs
    const navTabs = document.querySelectorAll('.nav-tab');
    const currentPath = window.location.pathname.replace(/\/$/, '') || '/';

    navTabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            const href = tab.getAttribute('href');
            if (!href || href === '#') {
                e.preventDefault();
                navTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                return;
            }
            
            const targetPath = new URL(href, window.location.origin).pathname.replace(/\/$/, '') || '/';
            
            if (targetPath === currentPath) {
                e.preventDefault();
                navTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
            }
        });
    });
}

// pricing
const productsContainer = document.getElementById('products-grid');
let lastProducts = null;
let productsFailed = false;

function RenderProductsError() {
    if (!productsContainer) return;
    productsFailed = true;

    productsContainer.innerHTML = `
        <div class="glass-card p-5 rounded-2xl flex flex-col items-center justify-center text-center col-span-full min-h-[200px]">
            <div class="text-[10px] font-bold uppercase tracking-widest text-[#c7b18f] mb-2">${T('home.pricing.errorTitle', "Couldn't load products")}</div>
            <div class="text-neutral-400 text-sm mb-4">${T('home.pricing.errorBody', "The game servers aren't reachable right now. Check your connection and try again.")}</div>
            <button class="products-retry-btn bg-white/5 hover:bg-white/10 text-white border border-white/10 rounded-lg px-5 py-2.5 font-bold uppercase text-[10px] tracking-wider transition-all">${T('home.pricing.retry', 'Retry')}</button>
        </div>
    `;

    const retryBtn = productsContainer.querySelector('.products-retry-btn');
    if (retryBtn) retryBtn.addEventListener('click', () => { LoadProducts(); });
}

function RenderProducts(products) {
    if (!productsContainer) return;
    productsContainer.innerHTML = '';

    products.forEach((product, index) => {
        let cardClass = 'glass-card p-5 rounded-2xl flex flex-col justify-between h-full min-h-[280px]';
        if (product.IsLifetime) cardClass += ' border border-[#c7b18f]/40';

        const staggerClass = `stagger-${Math.min(index + 1, 4)}`;

        const tickSvg = '<span class="perk-tick"><svg fill="none" stroke="currentColor" stroke-width="3.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg></span>';
        const crossSvg = '<span class="perk-tick is-muted"><svg fill="none" stroke="currentColor" stroke-width="3.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg></span>';
        const allFeatures = T('home.pricing.perk.allFeatures', 'All features included');

        const perks = product.IsFree ? `
                    <li class="perk-row">
                        ${tickSvg}
                        ${allFeatures}
                    </li>
                    <li class="perk-row">
                        ${tickSvg}
                        ${T('home.pricing.perk.watermark', 'Watermark shown in-app')}
                    </li>
                    <li class="perk-row is-muted">
                        ${crossSvg}
                        ${T('home.pricing.perk.noRole', 'No Discord role')}
                    </li>` : `
                    <li class="perk-row">
                        ${tickSvg}
                        ${allFeatures}
                    </li>
                    <li class="perk-row">
                        ${tickSvg}
                        ${T('home.pricing.perk.noWatermark', 'No watermark')}
                    </li>
                    <li class="perk-row">
                        ${tickSvg}
                        ${T('home.pricing.perk.buyerRole', 'Discord buyer role')}
                    </li>`;

        const html = `
            <div class="${cardClass} animate-on-scroll ${staggerClass}" style="transition-delay: ${index * 0.1}s;">
                <div class="flex justify-between items-center">
                    <span class="text-[10px] font-bold uppercase tracking-widest text-[#c7b18f]">${product.FormatDuration()}</span>
                    ${product.IsFree
                    ? `<span class="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#22c55e]/15 text-[#22c55e]">${T('home.pricing.badge.free', 'Free')}</span>`
                    : product.IsLifetime ? '<span class="text-[10px] font-bold text-[#c7b18f]">★</span>' : ''}
                </div>
                <div class="text-center py-4">
                    <span class="text-4xl font-black text-white">${product.FormatPrice()}</span>
                </div>
                <ul class="perk-list mb-4 px-1">
                    ${perks}
                </ul>
                <button class="product-btn w-full py-2.5 rounded-lg font-bold uppercase text-[10px] tracking-wider transition-all ${product.IsFree
                ? 'bg-white/5 hover:bg-white/10 text-white border border-white/10'
                : 'bg-[#c7b18f] hover:bg-[#b59f7d] text-black'
            }" data-product="${product.key}">
                    ${product.IsFree ? T('home.pricing.getKey', 'GET KEY') : T('home.pricing.buyNow', 'BUY NOW')}
                </button>
            </div>
        `;

        productsContainer.insertAdjacentHTML('beforeend', html);
    });

    document.querySelectorAll('.product-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const productKey = this.getAttribute('data-product');
            window.location.href = `/checkout/?product=${productKey}`;
        });
    });

    if (window.animateOnScrollObserver) {
        document.querySelectorAll('#products-grid .glass-card').forEach(el => {
            window.animateOnScrollObserver.observe(el);
        });
    }
}

async function LoadProducts() {
    if (!productsContainer) return;

    productsContainer.innerHTML = '';
    lastProducts = null;
    productsFailed = false;

    let products;
    try {
        products = await ProductsManager.FetchProducts();
    } catch (e) {
        RenderProductsError();
        return;
    }

    lastProducts = products;
    RenderProducts(products);
}

function RefreshProductsLanguage() {
    if (!productsContainer) return;
    if (lastProducts) RenderProducts(lastProducts);
    else if (productsFailed) RenderProductsError();
}
document.addEventListener('DOMContentLoaded', LoadProducts);

document.getElementById('hero-cta')?.addEventListener('click', async () => {
    const loggedIn = !!(window.DiscordAuth && window.DiscordAuth.currentUser);
    if (!loggedIn) {
        if (typeof window.Notify === 'function') window.Notify(T('home.download.loginRequired', 'You must log in with Discord to download Sheldon.'), 'warning', 6000);

        // Wait for the auth module, else fall back to full-page Discord OAuth.
        if (!window.DiscordAuth) {
            const startedAt = Date.now();
            while (!window.DiscordAuth && Date.now() - startedAt < 3000) {
                await new Promise(r => setTimeout(r, 100));
            }
        }

        if (window.DiscordAuth && typeof window.DiscordAuth.LoginPopup === 'function') {
            try { await window.DiscordAuth.LoginPopup(); } catch (e) {}
        } else {
            try {
                const apiUrl = await Api.GetApiUrl();
                const res = await fetch(`${apiUrl}/discord/login`);
                const data = await res.json();
                if (data && typeof data.url === 'string' && /^https:\/\/discord\.com\//i.test(data.url))
                {
                    window.location.href = data.url;
                }
            } catch (e) {}
        }
        return;
    }

    try {
        const mod = await import('./install.js');
        await mod.runInstall();
    } catch (e) {
        if (typeof window.Notify === 'function') window.Notify(T('home.download.installerFailed', 'Could not start the installer. Please try again.'), 'error', 5000);
    }
});

function getCachedServerInfo() {
    try {
        const raw = localStorage.getItem('cache_server_info');
        if (!raw) return null;
        const item = JSON.parse(raw);
        if (Date.now() - item.timestamp < 600000) return item.data;
        localStorage.removeItem('cache_server_info');
    } catch (e) {}
    return null;
}

function setCachedServerInfo(info) {
    try {
        localStorage.setItem('cache_server_info', JSON.stringify({ data: info, timestamp: Date.now() }));
    } catch (e) {}
}

// Only Discord's own CDN is trusted for the server art.
function isDiscordCdn(url) {
    return typeof url === 'string' && /^https:\/\/cdn\.discordapp\.com\//.test(url);
}

// Current art of the real Project Sheldon server. Used only when the API did not
// send it; the live /discord/servercount data wins.
const DISCORD_FALLBACK = {
    banner: './ui/community-banner.webp',
    icon: './favicon/icon.png'
};

// The card shows three groups from the real server, in this order.
const COMMUNITY_GROUPS = ['Status', 'Welcome', 'Server'];
const COMMUNITY_GROUP_KEYS = {
    status: 'home.community.group.status',
    welcome: 'home.community.group.welcome',
    server: 'home.community.group.server'
};

const FALLBACK_CATEGORIES = [
    { name: 'Status', channels: [{ name: 'projectsheldon.me' }, { name: 'roblox-updates' }, { name: 'partial-outage' }] },
    { name: 'Welcome', channels: [{ name: 'readme' }, { name: 'welcome-n-boosts' }, { name: 'roles' }] },
    { name: 'Server', channels: [{ name: 'rules' }, { name: 'announcements' }, { name: 'small-announcements' }, { name: 'community-help' }, { name: 'cool-stuff' }, { name: 'giveaways' }, { name: 'polls' }] }
];

// Splits a real channel name ("🌐┃projectsheldon.me") into its emoji and plain name.
function splitChannelName(raw) {
    const name = String(raw || '').trim();
    const m = name.match(/^(.*?)[┃︱|｜]\s*(.+)$/u);
    if(m) return { emoji: m[1].trim(), name: m[2].trim() };
    return { emoji: '', name };
}

function cleanCategoryName(raw) {
    const cleaned = String(raw || '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim();
    return cleaned || String(raw || '').trim();
}

function isPartialOutage(name) {
    return /^partial[- ]?outage$/i.test(String(name || '').trim());
}

// Rebuilds the channel index from the real server: only Status, Welcome and Server,
// one channel per row, plain names and the same monochrome icon for every row.
function renderServerChannels(categories) {
    const host = document.querySelector('.community-index');
    if(!host) return;
    const live = new Map();
    (Array.isArray(categories) ? categories : []).forEach(cat => {
        const key = cleanCategoryName(cat && cat.name).toLowerCase();
        if(!COMMUNITY_GROUPS.some(g => g.toLowerCase() === key)) return;
        const rows = (cat && Array.isArray(cat.channels) ? cat.channels : [])
            .map(ch => splitChannelName(ch && ch.name))
            .filter(ch => ch.name && !/^support-[a-z0-9]+-\d+$/i.test(ch.name));
        if(rows.length) live.set(key, rows);
    });
    const frag = document.createDocumentFragment();
    COMMUNITY_GROUPS.forEach(group => {
        const fallback = FALLBACK_CATEGORIES.find(g => g.name === group);
        const rows = live.get(group.toLowerCase()) || (fallback ? fallback.channels : []);
        if(!rows.length) return;
        const wrap = document.createElement('div');
        wrap.className = 'community-group';
        const title = document.createElement('div');
        title.className = 'community-category';
        const groupKey = COMMUNITY_GROUP_KEYS[group.toLowerCase()];
        title.textContent = groupKey ? T(groupKey, group) : group;
        wrap.appendChild(title);
        rows.forEach(ch => {
            const row = document.createElement('div');
            row.className = 'community-channel';
            const icon = document.createElement('span');
            icon.className = 'ci';
            icon.setAttribute('aria-hidden', 'true');
            const name = document.createElement('span');
            name.className = 'nm';
            name.textContent = ch.name;
            row.appendChild(icon);
            row.appendChild(name);
            if(isPartialOutage(ch.name)) {
                const dot = document.createElement('span');
                dot.className = 'dot';
                dot.setAttribute('aria-hidden', 'true');
                row.appendChild(dot);
            }
            wrap.appendChild(row);
        });
        frag.appendChild(wrap);
    });
    if(frag.childNodes.length) { host.textContent = ''; host.appendChild(frag); }
}

function applyServerInfo(info) {
    if (typeof info.count === 'number') {
        document.querySelectorAll('#discord-count, [data-discord-count]').forEach(el => { el.textContent = info.count.toLocaleString(); });
    }

    if (typeof info.online === 'number') {
        document.querySelectorAll('[data-discord-online]').forEach(el => { el.textContent = info.online.toLocaleString(); });
        document.querySelectorAll('[data-discord-online-wrap]').forEach(el => { el.hidden = false; });
    }

    if (typeof info.name === 'string' && info.name) {
        lastServerName = info.name;
        document.querySelectorAll('[data-discord-name]').forEach(el => { el.textContent = info.name; });
    }

    const icon = isDiscordCdn(info.icon) ? info.icon : DISCORD_FALLBACK.icon;
    if (icon) {
        document.querySelectorAll('[data-discord-icon]').forEach(el => {
            const img = el.querySelector('img');
            if (!img) return;
            img.src = icon;
            el.classList.add('has-image');
        });
    }

    const liveBanner = isDiscordCdn(info.banner) ? info.banner : '';
    const banner = liveBanner || DISCORD_FALLBACK.banner;
    if (banner) {
        document.querySelectorAll('[data-discord-banner]').forEach(el => {
            el.style.backgroundImage = `url("${banner}")`;
        });
    }

    lastCategories = Array.isArray(info.categories) && info.categories.length ? info.categories : FALLBACK_CATEGORIES;
    renderServerChannels(lastCategories);
}

let lastCategories = FALLBACK_CATEGORIES;
let lastServerName = null;

function RefreshCommunityLanguage() {
    if (lastServerName) document.querySelectorAll('[data-discord-name]').forEach(el => { el.textContent = lastServerName; });
    renderServerChannels(lastCategories);
}

// The join button only appears when the backend actually has an invite link.
async function syncCommunityJoin() {
    const btn = document.querySelector('[data-discord-join]');
    if (!btn) return;
    try {
        const link = await Api.GetLink('discord_invite');
        btn.hidden = !link;
    } catch (e) {
        btn.hidden = true;
    }
}

async function updateMemberCount() {
    try {
        const cached = getCachedServerInfo();
        if (cached) {
            applyServerInfo(cached);
            return;
        }

        const apiUrl = await Api.GetApiUrl();
        const res = await fetch(`${apiUrl}/discord/servercount`);
        const data = await res.json();
        if (data.count !== undefined) {
            const info = { count: data.count, online: data.online, name: data.name, icon: data.icon, banner: data.banner, categories: data.categories || null };
            applyServerInfo(info);
            setCachedServerInfo(info);
        }
    } catch (e) {
    }
}

updateMemberCount();
syncCommunityJoin();
setInterval(updateMemberCount, 600000);

// WorkInk reward claim, handled inline on the homepage.

// Read localStorage directly: currentUser lags behind Cloudflare, the token is enough.
function waitForLogin(timeoutMs) {
    const readToken = () => {
        try { const t = localStorage.getItem('discord_session'); if (t) return t; } catch (e) {}
        try { return window.DiscordAuth?.GetSessionToken?.() || null; } catch (e) { return null; }
    };
    return new Promise(resolve => {
        const start = Date.now();
        (function check() {
            const t = readToken();
            if (t) return resolve(t);
            if (Date.now() - start > timeoutMs) return resolve(null);
            setTimeout(check, 200);
        })();
    });
}

// Fire the homepage balance-gain animation once the balance chip is visible.
function playBalanceGain(added, oldBalance) {
    if (!(added > 0)) return;
    const poll = setInterval(() => {
        const el = document.querySelector('.user-balance');
        if (el && el.offsetParent !== null) {
            clearInterval(poll);
            setTimeout(() => { try { window.animateBalanceGain(added, oldBalance); } catch (e) {} }, 600);
        }
    }, 100);
    setTimeout(() => clearInterval(poll), 10000);
}

// Minimal, XSS-safe modal for the rare usage-reward free key.
let rewardModalSync = null;

function showRewardKey(key, product) {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,0.85);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;font-family:Inter,sans-serif;';
    const box = document.createElement('div');
    box.style.cssText = 'background:#111;border:1px solid rgba(255,255,255,0.1);border-radius:24px;padding:2rem;max-width:420px;width:90%;text-align:center;';
    const title = document.createElement('div');
    title.style.cssText = 'font-size:1rem;font-weight:800;color:#22c55e;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.25rem;';
    const sub = document.createElement('div');
    sub.style.cssText = 'font-size:0.7rem;color:#666;margin-bottom:1.25rem;';
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;gap:0.5rem;margin-bottom:1rem;';
    const input = document.createElement('input');
    input.type = 'text'; input.readOnly = true; input.value = key;
    input.style.cssText = 'flex:1;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:0.75rem 1rem;color:#c7b18f;font-size:0.8rem;letter-spacing:1px;outline:none;';
    const copyBtn = document.createElement('button');
    copyBtn.style.cssText = 'background:rgba(199,177,143,0.12);border:1px solid rgba(199,177,143,0.2);color:#c7b18f;border-radius:12px;padding:0 1rem;font-size:0.6rem;font-weight:800;text-transform:uppercase;letter-spacing:0.1em;cursor:pointer;';
    const closeBtn = document.createElement('button');
    closeBtn.style.cssText = 'padding:0.5rem 1.5rem;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:10px;color:#888;font-size:0.6rem;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;cursor:pointer;';
    let copied = false;
    const syncRewardTexts = () => {
        title.textContent = T('home.reward.title', 'Free key unlocked');
        sub.textContent = product || T('home.reward.license', 'License');
        copyBtn.textContent = copied ? T('home.reward.copied', 'Copied') : T('home.reward.copy', 'Copy');
        closeBtn.textContent = T('home.reward.close', 'Close');
    };
    syncRewardTexts();
    wrap.append(input, copyBtn);
    box.append(title, sub, wrap, closeBtn);
    overlay.append(box);
    document.body.appendChild(overlay);
    const onKey = (e) => { if(e.key === 'Escape' && overlay.isConnected) close(); };
    const close = () => {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        if (rewardModalSync === syncRewardTexts) rewardModalSync = null;
    };
    if (window.SheldonUI && window.SheldonUI.bindOverlayDismiss) window.SheldonUI.bindOverlayDismiss(overlay, close);
    else overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    closeBtn.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    copyBtn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(String(key)); copied = true; syncRewardTexts(); } catch (e) {}
    });
    rewardModalSync = syncRewardTexts;
    if (window.confetti) { try { window.confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } }); } catch (e) {} }
}

async function claimWorkinkToken() {
    const params = new URLSearchParams(location.search);
    let token = params.get('token');

    if (token) {
        // Stash it so it survives a full-page login redirect, then strip it from the URL so a
        // refresh can't re-submit a single-use token.
        try { sessionStorage.setItem('pending_workink_token', token); } catch (e) {}
        history.replaceState({}, '', location.pathname + location.hash);
    } else {
        try { token = sessionStorage.getItem('pending_workink_token'); } catch (e) {}
    }
        // The token arrives with a leading space (" <uuid>") – trim it.
    if (token) token = token.trim();
    if (!token) return;

    let sessionToken = await waitForLogin(4000);
    if (!sessionToken) {
        if (typeof window.Notify === 'function') window.Notify(T('home.claim.loginRequired', 'Log in with Discord to claim your reward.'), 'info', 5000);
        try { window.DiscordAuth?.LoginPopup?.(); } catch (e) {}
        sessionToken = await waitForLogin(180000);
        if (!sessionToken) return;
    }

    // Strict device checks: the grant REQUIRES a complete identity (no silent
    // fallback). If a blocker eats the checks, the user is told to turn it off –
    // and the stashed token is KEPT so they can retry after whitelisting.
    let gate = null;
    try { gate = await ensureChecksOrNotify(T('home.claim.feature', 'the free-key claim')); } catch (e) { gate = null; }
    if (!gate || !gate.ok) return;

    // About to consume the token – clear the stash so it can't loop.
    try { sessionStorage.removeItem('pending_workink_token'); } catch (e) {}

    try {
        const apiUrl = await Api.GetApiUrl();

        // Prefer the loaded profile, else /discord/me (authoritative for this session).
        let discordId = window.DiscordAuth?.currentUser?.id || null;
        if (!discordId) {
            const startedAt = Date.now();
            while (!discordId && Date.now() - startedAt < 3000) {
                await new Promise(r => setTimeout(r, 150));
                discordId = window.DiscordAuth?.currentUser?.id || null;
            }
        }
        if (!discordId) {
            try {
                const meRes = await fetch(`${apiUrl}/discord/me`, {
                    headers: { Authorization: 'Bearer ' + sessionToken },
                    credentials: 'include'
                });
                const meData = await meRes.json();
                if (meData && meData.success && meData.user && meData.user.id) discordId = String(meData.user.id);
            } catch (e) {}
        }

        // Form-urlencoded keeps this a CORS simple request (no preflight).
        const body = new URLSearchParams();
        body.set('token', token);
        if (discordId) body.set('discordId', discordId);
        body.set('sessionToken', sessionToken);
        if (gate.deviceId) body.set('fingerprint', gate.deviceId);
        if (gate.browserFp) body.set('browserFp', gate.browserFp);

        const res = await fetch(`${apiUrl}/workink/generate`, { method: 'POST', body });
        const data = await res.json().catch(() => null);

        if (data && data.ok && data.license) {
            showRewardKey(data.license.key, data.license.product);
        } else if (data && data.ok && data.new_balance !== undefined) {
            const added = (typeof data.added === 'number' && !isNaN(data.added)) ? data.added : 0;
            const oldBalance = Math.max(0, data.new_balance - added);
            if (added > 0) playBalanceGain(added, oldBalance);
            if (data.capped && typeof window.Notify === 'function')
                window.Notify(T('home.claim.balanceMaxed', 'Daily balance maxed – come back later.'), 'info', 5000);
            else if (added <= 0 && typeof window.Notify === 'function')
                window.Notify(T('home.claim.balanceUpdated', 'Balance updated.'), 'success', 3000);
        } else if ((res.status === 429 || (data && data.rate_limited_until))) {
            if (typeof window.Notify === 'function')
                window.Notify((data && data.message) || T('home.claim.dailyLimit', 'Daily limit reached – try again later.'), 'warning', 6000);
        } else if (data && data.message) {
            if (typeof window.Notify === 'function') window.Notify(data.message, 'error', 5000);
        }
    } catch (e) {
        if (typeof window.Notify === 'function') window.Notify(T('home.claim.failed', 'Could not claim your reward. Please try again.'), 'error', 5000);
    }
}

claimWorkinkToken();

// Re-render the JS-rendered homepage texts after language.js applied the
// static [data-i18n] markup on a language switch.
window.addEventListener('sheldon:lang', () => {
    RefreshProductsLanguage();
    RefreshCommunityLanguage();
    if (rewardModalSync) rewardModalSync();
});
