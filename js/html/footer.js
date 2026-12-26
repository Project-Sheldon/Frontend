(function()
{
    // Canonical site footer. Lives here so every page renders the identical block –
    // the same approach js/html/topbar.js takes for the nav. Host pages only need
    // <div id="shared-footer"></div> plus this script.
    const ICON_DISCORD = '<svg class="footer-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>';
    const ICON_YOUTUBE = '<svg class="footer-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z"/></svg>';
    function footerLink(platform, label, extraClass, icon, key)
    {
        return '<a href="javascript:void(0)" onclick="RedirectToPlatform(\'' + platform + '\')" ' +
            'class="site-footer-link text-neutral-400 hover:text-white transition-colors' + (extraClass || '') + '">' +
            (icon || '') + '<span class="site-footer-label"' + (key ? ' data-i18n="' + key + '"' : '') + '>' + label + '</span></a>';
    }

    function footerMarkup()
    {
        return '<footer class="site-footer pt-16 sm:pt-32 pb-16 border-t border-white/5 relative bg-black/40">' +
            '<div class="max-w-6xl mx-auto px-6">' +
                '<div class="flex flex-col md:flex-row justify-between items-start gap-12 mb-20">' +
                    '<div class="space-y-6 max-w-sm">' +
                        '<div class="text-3xl font-black tracking-tighter text-white flex items-center gap-3">' +
                            '<div class="logo-box w-8 h-8 flex items-center justify-center">' +
                                '<img src="/favicon/icon.png" alt="Logo" class="w-8 h-8">' +
                            '</div>SHELDON' +
                        '</div>' +
                        '<p class="text-neutral-500 text-sm font-medium leading-relaxed" data-i18n="footer.tagline">' +
                            'Have fun using Project Sheldon, and also if you can support me by purchasing a license!' +
                        '</p>' +
                    '</div>' +
                    '<div class="grid grid-cols-2 md:grid-cols-3 gap-8 sm:gap-12 md:gap-24">' +
                        '<div class="space-y-6">' +
                            '<h4 class="text-[0.65rem] font-black text-white uppercase tracking-[0.2em]" data-i18n="footer.community">Community</h4>' +
                            '<ul class="space-y-4 text-sm font-bold">' +
                                '<li>' + footerLink('personal_youtube', 'YouTube', '', ICON_YOUTUBE) + '</li>' +
                                '<li>' + footerLink('discord_invite', 'Discord Server', '', ICON_DISCORD, 'footer.discord') + '</li>' +
                            '</ul>' +
                        '</div>' +
                        '<div class="space-y-6">' +
                            '<h4 class="text-[0.65rem] font-black text-white uppercase tracking-[0.2em]" data-i18n="footer.legal">Legal</h4>' +
                            '<ul class="space-y-4 text-sm font-bold">' +
                                '<li><a href="/terms/" class="site-footer-link text-neutral-400 hover:text-white transition-colors"><span class="site-footer-label" data-i18n="footer.terms">Terms of Service</span></a></li>' +
                            '</ul>' +
                        '</div>' +
                        '<div class="space-y-6">' +
                            '<h4 class="text-[0.65rem] font-black text-white uppercase tracking-[0.2em]" data-i18n="footer.system">System</h4>' +
                            '<ul class="space-y-4 text-sm font-bold">' +
                                '<li>' + footerLink('status', 'Status', '', '', 'footer.status') + '</li>' +
                            '</ul>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="pt-8 border-t border-white/5 flex justify-center md:justify-start">' +
                    '<p class="text-neutral-600 text-[0.6rem] font-bold tracking-[0.1em] uppercase">' +
                        '&copy; <span data-footer-year>2026</span> <span data-i18n="footer.rights">PROJECT SHELDON &bull; ALL RIGHTS RESERVED</span>' +
                    '</p>' +
                '</div>' +
            '</div>' +
        '</footer>';
    }

    function ensureFooterStyles()
    {
        if(document.getElementById('sheldon-footer-styles')) return;
        // Shipped with the footer so no host page has to repeat these rules. Scoped
        // to .site-footer so a page's own `footer {}` layout rules still apply
        // (the dashboard offsets the footer by its sidebar width).
        // The underline tracks the label only: links keep the icon/dot outside the
        // text node and `.site-footer-label` is an inline box sized to its own text.
        const css =
            '.site-footer-link{display:inline-flex;align-items:center;gap:.5rem;min-width:0;max-width:100%;text-decoration:none}' +
            '.site-footer-label{position:relative;display:inline-block;overflow-wrap:anywhere}' +
            '.site-footer-label::after{content:"";position:absolute;bottom:-2px;left:0;width:0;height:1px;' +
                'background:#c7b18f;transition:width .3s ease}' +
            '.site-footer-link:hover .site-footer-label::after,.site-footer a:hover .site-footer-label::after{width:100%}' +
            '.site-footer a:not(.site-footer-link)::after{content:none}' +
            '.site-footer .footer-ico{display:block;width:.95rem;height:.95rem;flex:none;opacity:.75;transition:opacity .2s}' +
            '.site-footer-link:hover .footer-ico{opacity:1}';
        const el = document.createElement('style');
        el.id = 'sheldon-footer-styles';
        el.textContent = css;
        document.head.appendChild(el);
    }

    // The footer links through RedirectToPlatform, which lives in
    // js/util/redirect.js. Several pages never loaded it, so their footer buttons
    // threw on click – resolve it next to this file (works at any hosting depth)
    // and load it once.
    function redirectScriptURL()
    {
        try {
            const scripts = document.getElementsByTagName('script');
            for(let i = scripts.length - 1; i >= 0; i--)
            {
                const src = scripts[i].getAttribute('src') || '';
                if(src.includes('html/footer.js')) return src.replace('html/footer.js', 'util/redirect.js');
            }
        } catch(e) {}
        return '/js/util/redirect.js';
    }

    function ensureRedirect()
    {
        try
        {
            if(window.RedirectToPlatform) return;
            if(document.getElementById('sheldon-redirect-script')) return;
            const s = document.createElement('script');
            s.type = 'module';
            s.id = 'sheldon-redirect-script';
            s.src = redirectScriptURL();
            document.head.appendChild(s);
        } catch(e) {}
    }

    function stampYear()
    {
        document.querySelectorAll('[data-footer-year]').forEach(el =>
        {
            try { el.textContent = String(new Date().getFullYear()); } catch(e) {}
        });
    }

    function translateFooter()
    {
        // language.js may not have loaded yet on pages without the topbar –
        // its init() re-applies strings once it does.
        try
        {
            if(window.SheldonLang && typeof window.SheldonLang.applyStrings === 'function')
                window.SheldonLang.applyStrings();
        } catch(e) {}
    }

    function injectFooter()
    {
        ensureFooterStyles();
        const placeholder = document.getElementById('shared-footer');
        if(!placeholder || placeholder.dataset.footerInjected) return;
        placeholder.dataset.footerInjected = '1';
        placeholder.outerHTML = footerMarkup();
        ensureRedirect();
        stampYear();
        translateFooter();
    }

    // Inject now so deferred scripts can capture the footer links.
    if(document.getElementById('shared-footer')) injectFooter();
    else if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectFooter);
    else injectFooter();
})();
