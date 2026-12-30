(function()
{
    // language.js is injected dynamically by ensureLanguage(); fall back to
    // English until window.SheldonLang exists.
    function T(key, fallback, vars)
    {
        try { return window.SheldonLang && window.SheldonLang.tf ? window.SheldonLang.tf(key, vars, fallback) : fallback; }
        catch (e) { return fallback; }
    }

    function chevron()
    {
        return '<svg class="w-3 h-3 opacity-60 group-hover:rotate-180 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" /></svg>';
    }

    function globeIcon(cls)
    {
        return '<svg class="' + (cls || 'w-3.5 h-3.5') + '" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M12 21a9 9 0 100-18 9 9 0 000 18zm0 0c2.5 0 4.5-4 4.5-9S14.5 3 12 3 7.5 7 7.5 12s2 9 4.5 9zm-9-9h18" /></svg>';
    }

    function winIcon()
    {
        return '<img src="/ui/windows-logo.png" alt="" width="16" height="16" class="top-drop-win" aria-hidden="true">';
    }

    function panelLink(href, key, title, sub, onclick)
    {
        const click = onclick ? ' onclick="' + onclick + '"' : '';
        const tag = onclick && href === 'javascript:void(0)' ? 'a href="javascript:void(0)"' + click : 'a href="' + href + '"';
        return '<' + tag + ' class="block px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors">' +
            '<span class="block text-[14px] font-semibold text-neutral-200" data-i18n="' + key + '.t">' + title + '</span>' +
            '<span class="block text-[12px] text-neutral-500" data-i18n="' + key + '.s">' + sub + '</span></a>';
    }

    // Click (and hover) dropdown. Only one can stay open at a time – the wiring
    // below closes every sibling the moment another opens, and the panel carries
    // its own stacking context so it never slides under a neighbouring tab.
    function drop(key, label, inner)
    {
        return '<div class="relative group top-drop-wrap" data-drop-wrap>' +
            '<button type="button" class="top-link top-drop-btn" aria-haspopup="true" aria-expanded="false">' +
                '<span data-i18n="' + key + '">' + label + '</span>' + chevron() + '</button>' +
            '<div class="top-drop absolute top-full left-0" role="menu">' +
                '<div class="top-drop-panel min-w-[240px] bg-[#111] border border-white/10 rounded-2xl p-2 shadow-2xl">' + inner + '</div>' +
            '</div></div>';
    }

    // One button for every breakpoint. Below `lg` the label and the chevron are
    // hidden and the padding collapses, so it reads as a bare globe icon - the
    // dropdown that opens off it is unchanged.
    function langButton()
    {
        return '<button data-lang-btn class="flex items-center gap-2 px-2.5 lg:px-4 py-2 rounded-xl text-[0.65rem] font-black uppercase tracking-wide border border-white/10 text-neutral-300 hover:bg-white/5 hover:text-white transition-all" data-i18n-aria="lang.title" aria-label="Select language">' +
            '<span data-lang-flag class="top-lang-flag" aria-hidden="true">' + globeIcon('w-3.5 h-3.5') + '</span>' +
            '<span data-lang-current class="hidden lg:inline">English</span>' +
            '<svg class="hidden lg:inline w-3 h-3 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" /></svg></button>';
    }

    function navMarkup()
    {
        const drops =
            drop('nav.product', 'Product',
                panelLink('/', 'nav.product.overview', 'Overview', 'Get Sheldon today') +
                panelLink('/terms/', 'nav.product.terms', 'Terms of Service', 'Usage agreement') +
                panelLink('javascript:void(0)', 'nav.product.status', 'Status', 'Service health', "RedirectToPlatform('status')")) +
            drop('nav.docs', 'Documentation',
                panelLink('/luavm/', 'nav.docs.luavm', 'Lua VM docs', 'Guides and reference')) +
            drop('nav.download', 'Download',
                '<button data-nav-download class="w-full text-left block px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors">' +
                    '<span class="flex items-center gap-2 text-[14px] font-semibold text-neutral-200">' + winIcon() + '<span data-i18n="nav.download.win.t">Windows</span></span>' +
                    '<span class="block text-[12px] text-neutral-500" data-i18n="nav.download.win.s">Download for Windows</span></button>' +
                panelLink('/dashboard/', 'nav.download.dash', 'Dashboard', 'Keys and account')) +
            drop('nav.pricing', 'Pricing',
                panelLink('/#pricing', 'nav.pricing.plans', 'Plans', 'Compare licenses') +
                panelLink('/resellers/directory/', 'nav.pricing.resellers', 'Resellers', 'Verified sellers')) +
            drop('nav.community', 'Community',
                panelLink('javascript:void(0)', 'nav.community.discord', 'Discord server', 'Chat and support', "RedirectToPlatform('discord_invite')") +
                panelLink('/guides/', 'nav.community.guides', 'Guides', 'Step-by-step tutorials'));

        return '<nav class="fixed top-0 w-full z-[100] bg-[#0a0a0a] border-b border-white/10">' +
            '<div class="nav-shell max-w-[1400px] mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">' +
                '<div class="flex items-center gap-6 min-w-0">' +
                    // First in the DOM so that on mobile, once both groups are
                    // flattened with display:contents, the order reads
                    // logo / hamburger / account / discord / globe.
                    '<a href="/" class="logo-link flex items-center shrink-0" data-i18n-aria="nav.homeAria" aria-label="Sheldon home">' +
                        '<div class="logo-box w-7 h-7 flex items-center justify-center">' +
                            '<img src="/favicon/icon.png" alt="Logo" class="w-7 h-7">' +
                        '</div></a>' +
                    '<button class="mobile-menu-btn lg:hidden mobile-menu-btn-lead" onclick="toggleMobileMenu()" data-i18n-aria="nav.menuAria" aria-label="Menu">' +
                        '<svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">' +
                            '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />' +
                        '</svg>' +
                    '</button>' +
                    '<div class="hidden lg:flex items-center gap-0.5 nav-tabs-desktop">' + drops + '</div>' +
                '</div>' +

                '<div class="flex items-center gap-2 sm:gap-3 shrink-0">' +
                    '<button id="user-profile-trigger" type="button" class="hidden acct-chip" aria-haspopup="menu" aria-expanded="false">' +
                        '<span class="acct-avatar" aria-hidden="true">' +
                            '<img class="user-avatar hidden" src="" alt="">' +
                            '<span class="default-avatar">A</span>' +
                        '</span>' +
                        '<span class="acct-txt">' +
                            '<span class="user-name">Username</span>' +
                            '<span class="acct-bal"><span class="acct-bal-label" data-i18n="account.balanceLabel">Balance:</span><span class="user-balance hidden"></span></span>' +
                        '</span>' +
                        '<svg class="acct-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
                    '</button>' +

                    '<button id="discord-login-btn" class="btn-discord px-5 py-2 rounded-xl text-[0.65rem] font-black uppercase tracking-wide transition-all" data-i18n-aria="nav.signin.aria" aria-label="Sign in with Discord">' +
                        '<svg class="discord-login-icon w-3.5 h-3.5" viewBox="0 0 127.14 96.36" fill="#ffffff" aria-hidden="true">' +
                            '<path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a.41.41,0,0,0-.43.2,72.48,72.48,0,0,0-3.17,6.52,97.26,97.26,0,0,0-29,0,72.84,72.84,0,0,0-3.19-6.52.4.4,0,0,0-.43-.2A105.09,105.09,0,0,0,19.44,8.07a.44.44,0,0,0-.2.07C2.12,34,1.15,59.39,3.46,84.41a.48.48,0,0,0,.19.34A105.77,105.77,0,0,0,35.77,96.36a.42.42,0,0,0,.46-.22,74.22,74.22,0,0,0,6.42-10.38.4.4,0,0,0-.22-.56,68.7,68.7,0,0,1-10-4.76.41.41,0,0,1,0-.69c.83-.62,1.67-1.28,2.46-1.95a.39.39,0,0,1,.41-.05,73.4,73.4,0,0,0,57.48,0,.39.39,0,0,1,.41.05c.79.67,1.63,1.33,2.46,1.95a.41.41,0,0,1,0,.69,68.61,68.61,0,0,1-10,4.76.41.41,0,0,0-.22.56,74.8,74.8,0,0,0,6.43,10.38.42.42,0,0,0,.46.22,105.48,105.48,0,0,0,32.11-11.61.45.45,0,0,0,.19-.34c2.72-28.53-4.67-53.59-20-76.27A.39.39,0,0,0,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.07,65.69,84.69,65.69Z" />' +
                        '</svg>' +
                        '<svg class="discord-logout-icon w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                            '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />' +
                            '<polyline points="16 17 21 12 16 7" />' +
                            '<line x1="21" y1="12" x2="9" y2="12" />' +
                        '</svg>' +
                        '<svg class="discord-login-spinner w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
                            '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="3" stroke-opacity="0.25" />' +
                            '<path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" />' +
                        '</svg>' +
                        '<span id="discord-login-txt" class="hidden sm:inline" data-i18n="nav.signin">Sign in</span>' +
                    '</button>' +

                    langButton() +
                '</div>' +
            '</div>' +

            '<div class="mobile-menu" id="mobileMenu">' +
                '<div><div class="mobile-section-label" data-i18n="nav.product">Product</div>' +
                    '<a href="/" class="mobile-link" data-i18n="nav.product.overview.t">Overview</a>' +
                    '<a href="/terms/" class="mobile-link" data-i18n="nav.product.terms.t">Terms of Service</a>' +
                    '<a href="javascript:void(0)" onclick="RedirectToPlatform(\'status\')" class="mobile-link" data-i18n="nav.product.status.t">Status</a></div>' +
                '<div><div class="mobile-section-label" data-i18n="nav.docs">Documentation</div>' +
                    '<a href="/luavm/" class="mobile-link" data-i18n="nav.docs.luavm.t">Lua VM docs</a></div>' +
                '<div><div class="mobile-section-label" data-i18n="nav.download">Download</div>' +
                    '<a href="/dashboard/" class="mobile-link" data-i18n="nav.download.dash.t">Dashboard</a></div>' +
                '<div><div class="mobile-section-label" data-i18n="nav.pricing">Pricing</div>' +
                    '<a href="/#pricing" class="mobile-link" data-i18n="nav.pricing.plans.t">Plans</a>' +
                    '<a href="/resellers/directory/" class="mobile-link" data-i18n="nav.pricing.resellers.t">Resellers</a></div>' +
                '<div><div class="mobile-section-label" data-i18n="nav.community">Community</div>' +
                    '<a href="javascript:void(0)" onclick="RedirectToPlatform(\'discord_invite\')" class="mobile-link" data-i18n="nav.community.discord.t">Discord server</a>' +
                    '<a href="/guides/" class="mobile-link" data-i18n="nav.community.guides.t">Guides</a></div>' +
            '</div>' +
        '</nav>';
    }

    function closeAllDrops(except)
    {
        document.querySelectorAll('.top-drop-wrap.is-open').forEach(function (wrap)
        {
            if(wrap === except) return;
            wrap.classList.remove('is-open');
            const btn = wrap.querySelector('.top-drop-btn');
            if(btn) btn.setAttribute('aria-expanded', 'false');
        });
    }

    function openDrop(wrap)
    {
        if(!wrap || wrap.classList.contains('is-open')) return;
        closeAllDrops(wrap);
        wrap.classList.add('is-open');
        const btn = wrap.querySelector('.top-drop-btn');
        if(btn) btn.setAttribute('aria-expanded', 'true');
    }

    function wireDropdowns()
    {
        if(window.__topbarDropsWired) return;
        window.__topbarDropsWired = true;

        document.addEventListener('click', function (e)
        {
            const btn = e.target && e.target.closest ? e.target.closest('.top-drop-btn') : null;
            if(btn)
            {
                e.preventDefault();
                e.stopPropagation();
                const wrap = btn.closest('.top-drop-wrap');
                // Pointer hover may have opened it a moment before the click landed –
                // treat that click as confirmation, not a toggle closed.
                if(wrap.dataset.hoverOpened === '1')
                {
                    delete wrap.dataset.hoverOpened;
                    openDrop(wrap);
                    return;
                }
                if(wrap.classList.contains('is-open')) closeAllDrops(null);
                else openDrop(wrap);
                return;
            }
            const link = e.target && e.target.closest ? e.target.closest('.top-drop-wrap a') : null;
            if(link)
            {
                // Let the navigation happen, but never leave a panel hanging.
                closeAllDrops(null);
                return;
            }
            if(!e.target || !e.target.closest || !e.target.closest('.top-drop-wrap')) closeAllDrops(null);
        }, true);

        document.addEventListener('mouseover', function (e)
        {
            // Hover keeps the desktop feel: opening one panel closes any other.
            const wrap = e.target && e.target.closest ? e.target.closest('.top-drop-wrap') : null;
            if(wrap && window.matchMedia('(hover:hover) and (min-width:1024px)').matches)
            {
                if(!wrap.classList.contains('is-open'))
                {
                    openDrop(wrap);
                    wrap.dataset.hoverOpened = '1';
                }
            }
        });

        document.addEventListener('keydown', function (e)
        {
            if(e.key === 'Escape') closeAllDrops(null);
        });

        window.addEventListener('resize', function () { closeAllDrops(null); });
        // Any scroll past the bar should dismiss the panel rather than drift with it.
        window.addEventListener('scroll', function () { closeAllDrops(null); }, { passive: true });
    }

    // ── Page transition loading screen ────────────────────────────────────────
    // Shown for internal link navigations after a short delay (so instant loads
    // never flash). ESC plays the browser stop button: the veil lifts and the
    // cancelled navigation leaves the current page untouched.
    function ensureLoaderStyles()
    {
        if(document.getElementById('sheldon-loader-styles')) return;
        const css =
            '#sheldon-pageloader{position:fixed;inset:0;z-index:99990;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;' +
                'background:radial-gradient(70% 60% at 50% 35%,rgba(230,200,146,.14),transparent 62%),radial-gradient(60% 50% at 50% 100%,rgba(88,101,242,.12),transparent 60%),#090807;' +
                'color:#f4efe7;font-family:Inter,system-ui,-apple-system,sans-serif;opacity:0;transition:opacity .22s ease;pointer-events:none}' +
            '#sheldon-pageloader.show{opacity:1;pointer-events:auto}' +
            '#sheldon-pageloader .pl-card{display:flex;flex-direction:column;align-items:center;gap:12px;padding:28px 34px;border-radius:28px;' +
                'background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.02));border:1px solid rgba(255,255,255,.09);' +
                'box-shadow:0 30px 70px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.06)}' +
            '#sheldon-pageloader .pl-logo{width:56px;height:56px;border-radius:18px;background:linear-gradient(140deg,#f0d7a8,#a87c46);display:flex;align-items:center;justify-content:center;' +
                'box-shadow:0 14px 30px rgba(199,157,97,.28);overflow:hidden}' +
            '#sheldon-pageloader .pl-logo img{width:34px;height:34px;display:block;object-fit:contain}' +
            '#sheldon-pageloader .pl-title{font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-size:18px;font-weight:600;letter-spacing:-.02em;color:#fbf6ee}' +
            '#sheldon-pageloader .pl-sub{font-size:12px;color:#a79e90;margin-top:-6px}' +
            '#sheldon-pageloader .pl-bar{width:190px;height:4px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:4px}' +
            '#sheldon-pageloader .pl-bar i{display:block;width:45%;height:100%;border-radius:999px;background:linear-gradient(90deg,#c79d61,#f5e2bd);animation:plSlide 1.15s ease-in-out infinite}' +
            '@keyframes plSlide{0%{transform:translateX(-110%)}100%{transform:translateX(240%)}}' +
            '#sheldon-pageloader .pl-hint{font-size:10.5px;color:#7d7467;margin-top:10px;text-align:center}';
        const el = document.createElement('style');
        el.id = 'sheldon-loader-styles';
        el.textContent = css;
        document.head.appendChild(el);
    }

    let loaderEl = null;
    let loaderTimer = null;
    let navPending = false;

    function ensureLoader()
    {
        if(loaderEl) return loaderEl;
        ensureLoaderStyles();
        loaderEl = document.createElement('div');
        loaderEl.id = 'sheldon-pageloader';
        loaderEl.setAttribute('role', 'status');
        loaderEl.setAttribute('aria-live', 'polite');
        loaderEl.innerHTML =
            '<div class="pl-card">' +
                '<div class="pl-logo"><img src="/favicon/icon.png" alt=""></div>' +
                '<div class="pl-title" data-i18n="loader.title">Please wait</div>' +
                '<div class="pl-sub" data-pl-page data-i18n="loader.loadingNext">Loading the next page…</div>' +
                '<div class="pl-bar"><i></i></div>' +
            '</div>' +
            '<div class="pl-hint" data-i18n="loader.cancelHint">Press ESC or the browser stop button to cancel</div>';
        document.body.appendChild(loaderEl);
        try { if(window.SheldonLang && typeof window.SheldonLang.applyStrings === 'function') window.SheldonLang.applyStrings(); } catch (e) {}
        return loaderEl;
    }

    function hideLoader()
    {
        if(loaderTimer) { clearTimeout(loaderTimer); loaderTimer = null; }
        navPending = false;
        if(loaderEl) loaderEl.classList.remove('show');
    }

    function wirePageLoader()
    {
        if(window.__sheldonPageLoaderWired) return;
        window.__sheldonPageLoaderWired = true;

        document.addEventListener('click', function (e)
        {
            if(e.defaultPrevented) return;
            if(e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
            if(!a) return;
            if(a.target && a.target !== '_self') return;
            if(a.hasAttribute('download')) return;
            const raw = a.getAttribute('href') || '';
            if(!raw || raw.charAt(0) === '#' || /^(javascript|mailto|tel|sms|blob|data):/i.test(raw)) return;
            let url;
            try { url = new URL(raw, location.href); } catch (err) { return; }
            if(url.origin !== location.origin) return;
            if(url.pathname === location.pathname && url.search === location.search) return;

            const loader = ensureLoader();
            const pageEl = loader.querySelector('[data-pl-page]');
            if(pageEl)
            {
                const label = (a.textContent || '').replace(/\s+/g, ' ').trim();
                if(label) pageEl.removeAttribute('data-i18n');
                pageEl.textContent = label ? T('loader.opening', 'Opening {page}…', { page: label.slice(0, 48) }) : T('loader.loadingNext', 'Loading the next page…');
            }
            if(loaderTimer) clearTimeout(loaderTimer);
            navPending = true;
            loaderTimer = setTimeout(function ()
            {
                loaderTimer = null;
                if(navPending && loader) loader.classList.add('show');
            }, 90);
        });

        // ESC = stop. The browser stops the pending navigation; the veil drops too.
        window.addEventListener('keydown', function (e)
        {
            if(e.key === 'Escape' && loaderEl && loaderEl.classList.contains('show'))
            {
                try { window.stop(); } catch (err) {}
                hideLoader();
            }
        }, true);

        window.addEventListener('pageshow', hideLoader);
        document.addEventListener('visibilitychange', function ()
        {
            if(document.visibilityState === 'visible') hideLoader();
        });
    }

    // Homepage only: the bar floats transparent over the hero until the page scrolls.
    // topbar.js runs before the hero markup exists on the landing page, so the
    // homepage check waits for DOMContentLoaded.
    function wireTransparentTopbar()
    {
        function wire()
        {
            if(!document.getElementById('hero-cta')) return;
            const nav = document.querySelector('nav.fixed.top-0');
            if(!nav || nav.dataset.atTopWired) return;
            nav.dataset.atTopWired = '1';
            function sync()
            {
                nav.classList.toggle('is-at-top', (window.scrollY || window.pageYOffset || 0) < 8);
            }
            sync();
            window.addEventListener('scroll', sync, { passive: true });
            window.addEventListener('pageshow', sync);
        }
        if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
        else wire();
    }

    function injectTopbar()
    {
        ensureTopbarStyles();
        const placeholder = document.getElementById('shared-topbar');
        if(!placeholder || placeholder.dataset.topbarInjected) return;
        placeholder.dataset.topbarInjected = '1';
        placeholder.outerHTML = navMarkup();
        wireTransparentTopbar();
        wireTryButtons();
        wireDropdowns();
        wirePageLoader();
        ensureLanguage();
    }

    // Language selector lives in js/util/language.js – resolve it next to this
    // file (works at any hosting depth), fall back to site-absolute. Load once.
    function langScriptURL()
    {
        try {
            const scripts = document.getElementsByTagName('script');
            for (let i = scripts.length - 1; i >= 0; i--)
            {
                const src = scripts[i].getAttribute('src') || '';
                if (src.includes('topbar.js')) return src.replace('html/topbar.js', 'util/language.js');
            }
        } catch (e) {}
        return '/js/util/language.js';
    }

    function ensureLanguage()
    {
        try {
            if(window.SheldonLang) { window.SheldonLang.init(); return; }
            if(document.getElementById('sheldon-lang-script')) return;
            // Pages that ship a static language.js tag are already fetching it; injecting
            // a second copy made the 1.1 MB bundle parse and run twice.
            if(document.querySelector('script[src*="util/language.js"]')) return;
            const s = document.createElement('script');
            s.id = 'sheldon-lang-script';
            s.src = langScriptURL();
            s.onload = function() { try { window.SheldonLang.init(); } catch(e) {} };
            document.head.appendChild(s);
        } catch(e) {}
    }

    function ensureTopbarStyles()
    {
        if(document.getElementById('sheldon-topbar-styles')) return;
        // Everything the injected topbar needs to look right, so it never depends
        // on the host page shipping its own copy of these rules – or on the
        // Tailwind CDN (adblock often blocks it, and one page shipped a global
        // `.hidden !important` that blanked the desktop nav). Own layout here,
        // Tailwind classes in the markup stay as progressive enhancement.
        const css =
            // Fixed bar shell – no Tailwind needed.
            'nav.fixed.top-0{position:fixed;top:0;left:0;right:0;width:100%;z-index:100;background:#0a0a0a;border-bottom:1px solid rgba(255,255,255,.1);transition:background .25s ease,border-bottom-color .25s ease}' +
            'nav.fixed.top-0.is-at-top{background:transparent!important;border-bottom-color:transparent!important}' +
            '.nav-shell{max-width:1400px;margin:0 auto;padding:0 1rem;height:64px;display:flex;align-items:center;justify-content:space-between;gap:1rem}' +
            '@media(min-width:768px){.nav-shell{padding:0 2rem}}' +
            '.nav-shell>div{display:flex;align-items:center;gap:.5rem;min-width:0}' +
            '.nav-shell>div:first-child{gap:1.5rem}' +
            // Logo: keep the 28px slot so the nav on its right never shifts, but
            // render the mark at 130% (36.4px) centred on that slot. Page-level
            // mobile overrides are outranked so every page shows the same size.
            'nav.fixed.top-0 .logo-link{display:flex;align-items:center;flex:none;text-decoration:none}' +
            'nav.fixed.top-0 .logo-link .logo-box{width:1.75rem!important;height:1.75rem!important;flex:none;overflow:visible!important;display:flex;align-items:center;justify-content:center;transition:transform .3s ease}' +
            'nav.fixed.top-0 .logo-link .logo-box:hover{transform:rotate(10deg) scale(1.05)}' +
            'nav.fixed.top-0 .logo-link .logo-box img{width:2.275rem!important;height:2.275rem!important;max-width:none!important;max-height:none!important;flex:none;display:block;object-fit:contain}' +
            // Desktop dropdown tabs – visible on desktop even if a page defines
            // `.hidden !important` (that rule beat Tailwind's `lg:flex` before).
            '.nav-tabs-desktop{display:flex!important;align-items:center;gap:.125rem;position:relative}' +
            '.top-drop-wrap{position:relative}' +
            '.top-drop-wrap.is-open{z-index:500}' +
            '.top-link{display:flex;align-items:center;gap:.35rem;padding:.5rem .75rem;font-size:14px;font-weight:600;color:rgba(255,255,255,.7);transition:color .2s;white-space:nowrap;background:none;border:none;cursor:pointer;font-family:inherit}' +
            '.top-link:hover,.top-drop-wrap.is-open>.top-link{color:#fff}' +
            // Panels: hidden until their own wrap is open, high stacking so an open
            // panel never slides under the next tab (the old hover CSS let both
            // neighbours paint at once and overlap).
            '.top-drop{position:absolute;top:100%;left:0;z-index:600;padding-top:.5rem;opacity:0;visibility:hidden;pointer-events:none;transform:translateY(4px);transition:opacity .18s ease,visibility .18s ease,transform .18s ease}' +
            '.top-drop-wrap.is-open>.top-drop{opacity:1;visibility:visible;pointer-events:auto;transform:none}' +
            '.top-drop-panel{min-width:240px;background:#111;border:1px solid rgba(255,255,255,.1);border-radius:1rem;padding:.5rem;box-shadow:0 30px 70px rgba(0,0,0,.65)}' +
            '.top-drop-win{width:16px;height:16px;object-fit:contain;flex:none}' +
            // Hamburger hidden on desktop by default.
            '.mobile-menu-btn{display:none!important;background:none;border:0;color:#fff;cursor:pointer;padding:8px}' +
            '.mobile-menu-btn svg{width:1.5rem;height:1.5rem;display:block}' +
            // Language label + chevron: flag-only on mobile, labeled on desktop.
            // Beats both Tailwind's `hidden lg:inline` and any page global.
            '[data-lang-current]{display:none}' +
            '[data-lang-btn]>svg:last-child{display:none}' +
            '[data-lang-flag]{display:inline-flex;align-items:center;justify-content:center;line-height:0}' +
            '[data-lang-flag] svg,[data-lang-flag] img{width:20px;height:14px;border-radius:2px;display:block;object-fit:cover}' +
            '@media(min-width:1024px){[data-lang-current]{display:inline!important}[data-lang-btn]>svg:last-child{display:inline-block!important}}' +
            // Blur declared in every state for the same reason as the account chip.
            '[data-lang-btn]{-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}' +
            // Sign-in label: icon-only on small screens.
            '#discord-login-txt{display:none}' +
            '@media(min-width:640px){#discord-login-txt{display:inline!important}}' +
            // Account chip: one capsule holding avatar, name, balance and chevron.
            // Blur stays declared in both states so crossing the homepage top edge only
            // swaps colours – toggling backdrop-filter on/off rebuilt the glass layer
            // behind the bar and dropped a frame at the threshold.
            '#user-profile-trigger.acct-chip{display:inline-flex!important;align-items:center;gap:11px;height:44px;padding:0 13px 0 6px;margin:0;border-radius:999px;background:#151517;border:1px solid rgba(255,255,255,.09);color:inherit;cursor:pointer;font-family:Inter,system-ui,-apple-system,sans-serif;line-height:1;text-align:left;box-sizing:border-box;flex:none;min-width:0;appearance:none;-webkit-appearance:none;-webkit-backdrop-filter:blur(16px) saturate(1.2);backdrop-filter:blur(16px) saturate(1.2);transition:background .2s ease,border-color .2s ease}' +
            '#user-profile-trigger.acct-chip.hidden{display:none!important}' +
            '#user-profile-trigger .acct-avatar{width:32px;height:32px;border-radius:999px;flex:none;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;font-family:"Space Grotesk",Inter,sans-serif;font-size:11.5px;font-weight:700;letter-spacing:.01em;color:#f5ead6;background:linear-gradient(140deg,#7a674c,#2a2118 78%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}' +
            '#user-profile-trigger .acct-avatar .user-avatar{width:100%;height:100%;object-fit:cover;display:block;border-radius:inherit}' +
            '#user-profile-trigger .acct-avatar .user-avatar.hidden{display:none!important}' +
            '#user-profile-trigger .acct-avatar .default-avatar{display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;line-height:1}' +
            '#user-profile-trigger .acct-avatar .default-avatar.hidden{display:none!important}' +
            '#user-profile-trigger .acct-txt{display:flex;flex-direction:column;align-items:flex-start;gap:3px;line-height:1;text-align:left;min-width:0}' +
            '#user-profile-trigger .user-name{display:block;font-size:13.5px;font-weight:600;letter-spacing:-.01em;color:#f5f3ef;white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis;line-height:1}' +
            '#user-profile-trigger .acct-bal{display:inline-flex;align-items:baseline;gap:5px;white-space:nowrap;line-height:1}' +
            '#user-profile-trigger .acct-bal-label{font-family:Inter,system-ui,-apple-system,sans-serif;font-size:11px;font-weight:500;letter-spacing:0;color:#a39a8b;line-height:1}' +
            '#user-profile-trigger .user-balance{font-family:Inter,system-ui,-apple-system,sans-serif;font-size:12.5px;font-weight:700;letter-spacing:-.01em;color:#ecd6b0;line-height:1;font-variant-numeric:tabular-nums}' +
            '#user-profile-trigger .user-balance.hidden{display:none!important}' +
            '#user-profile-trigger .acct-chevron{width:12px;height:12px;flex:none;opacity:.5;color:#f5f3ef;margin-left:1px;transition:opacity .2s ease}' +
            '#user-profile-trigger.acct-chip:hover{background:#1c1c1f;border-color:rgba(255,255,255,.17)}' +
            '#user-profile-trigger.acct-chip:hover .acct-chevron{opacity:.9}' +
            '#user-profile-trigger.acct-chip:focus-visible{outline:2px solid rgba(199,177,143,.75);outline-offset:2px}' +
            // At top of the homepage: frosted chip, glass language trigger and brighter links over the hero.
            'nav.fixed.top-0.is-at-top #user-profile-trigger.acct-chip{background:rgba(8,8,9,.55);border-color:rgba(255,255,255,.17);box-shadow:0 12px 30px -14px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.09)}' +
            'nav.fixed.top-0.is-at-top #user-profile-trigger.acct-chip:hover{background:rgba(8,8,9,.68);border-color:rgba(255,255,255,.28)}' +
            'nav.fixed.top-0.is-at-top #user-profile-trigger .acct-bal-label{color:#cfc5b4}' +
            'nav.fixed.top-0.is-at-top .top-link{color:rgba(255,255,255,.9);text-shadow:0 1px 10px rgba(0,0,0,.45)}' +
            'nav.fixed.top-0.is-at-top [data-lang-btn]{background:rgba(10,10,11,.34);border-color:rgba(255,255,255,.17);color:#f0eeea}' +
            'nav.fixed.top-0.is-at-top [data-lang-btn]:hover{background:rgba(10,10,11,.52);border-color:rgba(255,255,255,.28)}' +
            '@media(max-width:640px){#user-profile-trigger.acct-chip{gap:8px;padding:0 10px 0 5px;height:42px}#user-profile-trigger .acct-avatar{width:30px;height:30px;font-size:11px}#user-profile-trigger .user-name{max-width:84px;font-size:13px}#user-profile-trigger .acct-bal-label{font-size:10.5px}#user-profile-trigger .user-balance{font-size:12px}}' +
            '#discord-login-btn.btn-discord{background:#5865F2;color:#fff;display:inline-flex;align-items:center;gap:.5rem;transition:all .3s ease;border:0;cursor:pointer;font-family:inherit}' +
            // The ID selector above outranks Tailwind's `.hidden`, so auth.js could
            // never hide the button when signed in – both buttons showed at once.
            '#discord-login-btn.hidden{display:none!important}' +
            '#discord-login-btn.btn-discord:hover{background:#4752c4;transform:translateY(-2px);box-shadow:0 10px 30px rgba(88,101,242,.3)}' +
            '#discord-login-btn.btn-discord.is-authed{background:#fff;color:#000}' +
            '#discord-login-btn.btn-discord.is-authed:hover{background:#c7b18f;box-shadow:0 10px 30px rgba(199,177,143,.3)}' +
            '#discord-login-btn.btn-discord.is-loading{pointer-events:none;opacity:.85}' +
            '.discord-logout-icon,.discord-login-spinner{display:none}' +
            '#discord-login-btn.is-authed .discord-login-icon{display:none}' +
            '#discord-login-btn.is-authed .discord-logout-icon{display:inline-block}' +
            '#discord-login-btn.is-loading .discord-login-icon,#discord-login-btn.is-loading .discord-logout-icon{display:none}' +
            '#discord-login-btn.is-loading .discord-login-spinner{display:inline-block;animation:discordSpin .7s linear infinite}' +
            '@keyframes discordSpin{to{transform:rotate(360deg)}}' +
            '.mobile-section-label{font-size:.6rem;font-weight:800;text-transform:uppercase;letter-spacing:.2em;color:#525252;padding:0 .25rem}' +
            '.mobile-link{display:block;padding:.65rem .75rem;border-radius:.75rem;font-size:.9rem;font-weight:600;color:#d4d4d4;transition:all .2s;text-decoration:none}' +
            '.mobile-link:hover{background:rgba(255,255,255,.06);color:#fff}' +
            // The whole mobile-menu box, not just its spacing. Host pages carry
            // their own copy of `.mobile-menu{display:none}` / `.show{display:flex}`,
            // and the ones that do not (guides, luavm, resellers) left the panel
            // permanently on screen - the hamburger toggled a class nothing read.
            // Owning display here with !important makes the toggle work on every
            // page regardless of what the page's stylesheet happens to say.
            '.mobile-menu{display:none!important;position:fixed;top:64px;left:0;right:0;z-index:999;' +
                'max-height:calc(100vh - 64px);overflow-y:auto;-webkit-overflow-scrolling:touch;' +
                'flex-direction:column;gap:1rem;padding:1rem 1.25rem 1.5rem;' +
                'background:#050505;' +
                'border-bottom:1px solid rgba(255,255,255,.1)}' +
            '.mobile-menu.show{display:flex!important}' +
            // Mobile has no room for two groups, so flatten them into one flex row
            // and let DOM order do the work: logo, hamburger, account, Discord,
            // globe. The auto margin on the hamburger pushes the account and
            // buttons to the right edge.
            '@media (max-width:1023px){.nav-tabs-desktop{display:none!important}.mobile-menu-btn{display:block!important}' +
            '.nav-shell{justify-content:flex-end!important;gap:.5rem!important}' +
            '.nav-shell>div{display:contents}' +
            '.mobile-menu-btn-lead{margin-right:auto}' +
            '#discord-login-btn.btn-discord{padding:.5rem .75rem!important}' +
            '#discord-login-btn .discord-login-icon,#discord-login-btn .discord-logout-icon,#discord-login-btn .discord-login-spinner{width:1.25rem;height:1.25rem}}';
        const el = document.createElement('style');
        el.id = 'sheldon-topbar-styles';
        el.textContent = css;
        document.head.appendChild(el);
    }

    function wireTryButtons()
    {
        // Landing page owns the download flow via #hero-cta (login-aware) –
        // don't also fire the generic /#pricing navigation there.
        if (document.getElementById('hero-cta')) return;
        document.querySelectorAll('[data-nav-download]').forEach(btn =>
        {
            btn.addEventListener('click', () =>
            {
                document.getElementById('mobileMenu')?.classList.remove('show');
                window.location.href = '/#pricing';
            });
        });
    }

    // Inject now so deferred scripts can capture login nodes.
    if(document.getElementById('shared-topbar'))
    {
        injectTopbar();
    }
    else if(document.readyState === 'loading')
    {
        document.addEventListener('DOMContentLoaded', injectTopbar);
    }
    else
    {
        injectTopbar();
    }

    window.toggleMobileMenu = function()
    {
        const menu = document.getElementById('mobileMenu');
        if(menu) menu.classList.toggle('show');
    };

    // Close mobile menu on link click (language button manages the menu itself –
    // it needs the anchor rect before the menu collapses).
    document.addEventListener('click', function(e)
    {
        if(e.target && e.target.closest && e.target.closest('[data-lang-btn]')) return;
        const link = e.target && e.target.closest ? e.target.closest('#mobileMenu a, #mobileMenu button') : null;
        if(link)
        {
            const menu = document.getElementById('mobileMenu');
            if(menu) menu.classList.remove('show');
            return;
        }

        const menu = document.getElementById('mobileMenu');
        if(!menu || !menu.classList.contains('show')) return;
        if(menu.contains(e.target) || (e.target.closest && e.target.closest('.mobile-menu-btn'))) return;
        menu.classList.remove('show');
    });

    window.addEventListener('resize', function()
    {
        const menu = document.getElementById('mobileMenu');
        if(menu && window.innerWidth > 1023) menu.classList.remove('show');
    });
})();
