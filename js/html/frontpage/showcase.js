// Showcase videos: every .yt-lazy[data-yt] becomes a thumbnail that swaps to the
// YouTube player on click, so no iframe loads until someone asks for it.
// #showcase-track is an endless strip: its cards are cloned into extra copies
// and the CSS animation slides it by exactly one set width, so the loop never
// jumps. The copies also leave a full set of headroom so manual scrolling can
// wrap around in both directions without ever reaching the end of the track.
(function () {
    // Translate the labels this script generates. Falls back to the English
    // literal while the language bundle is missing or a key is not defined yet.
    function T(key, fallback, vars) {
        try { return window.SheldonLang && SheldonLang.tf ? SheldonLang.tf(key, vars, fallback) : fallback; }
        catch (e) { return fallback; }
    }

    const playIcon = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>';
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const track = document.getElementById('showcase-track');

    if (track && !reduceMotion) {
        const cards = [...track.children];
        // The slide consumes one set and manual scrolling adds on top of it, so
        // the strip needs 2 + (viewport / set width) sets to stay covered all
        // the way to the wrap point (always at least one original + two copies).
        const setWidth = track.scrollWidth;
        const viewWidth = Math.max(window.innerWidth || 0, (window.screen && window.screen.width) || 0);
        const copies = setWidth > 0 ? Math.max(3, Math.ceil(2 + viewWidth / setWidth)) : 1;
        for (let copy = 1; copy < copies; copy++) {
            cards.forEach(card => {
                const clone = card.cloneNode(true);
                clone.setAttribute('aria-hidden', 'true');
                clone.setAttribute('data-clone', '');
                track.append(clone);
            });
        }
        track.style.setProperty('--marquee-copies', String(copies));
        track.style.setProperty('--marquee-shift', `${-100 / copies}%`);
        track.style.setProperty('--marquee-duration', `${Math.max(cards.length, 1) * 7}s`);
    }

    // Mouse-wheel anywhere over the strip scrolls it sideways using the wheel's
    // delta (vertical wheel included) so desktop users can scrub at their own
    // pace instead of waiting for the marquee. Lines up with native trackpads.
    // Scroll positions wrap by one set width in both directions, so scrubbing
    // loops forever instead of stopping at either end.
    document.querySelectorAll('.showcase-marquee').forEach(strip => {
        const stripTrack = strip.querySelector('.showcase-track');
        const setLoop = () => {
            if (!stripTrack) return 0;
            const copies = Number(stripTrack.style.getPropertyValue('--marquee-copies')) || 0;
            if (copies < 2) return 0;
            const width = (stripTrack.getBoundingClientRect().width || stripTrack.scrollWidth) / copies;
            return width > 1 ? width : 0;
        };

        strip.addEventListener('wheel', (e) => {
            const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
            if (!delta) return;
            const before = strip.scrollLeft;
            const loop = setLoop();
            let next = before + delta;
            if (loop) next = ((next % loop) + loop) % loop;
            strip.scrollLeft = next;
            if (strip.scrollLeft !== before) {
                e.preventDefault();
                strip.classList.add('is-scrubbing');
            }
        }, { passive: false });

        strip.addEventListener('scroll', () => {
            const loop = setLoop();
            if (loop) {
                const at = strip.scrollLeft;
                if (at >= loop || at < 0) strip.scrollLeft = ((at % loop) + loop) % loop;
            }
            if (strip._scrubTimer) clearTimeout(strip._scrubTimer);
            strip._scrubTimer = setTimeout(() => strip.classList.remove('is-scrubbing'), 900);
        }, { passive: true });

        // The marquee only runs while the strip is near the viewport. Off screen
        // the CSS keeps the track paused (see .showcase-track in index.html).
        if (!reduceMotion && 'IntersectionObserver' in window) {
            new IntersectionObserver(entries => {
                const entry = entries[entries.length - 1];
                strip.classList.toggle('is-inview', !!(entry && entry.isIntersecting));
            }, { rootMargin: '150px 0px' }).observe(strip);
        } else {
            strip.classList.add('is-inview');
        }
    });

    function videoTitle(item) {
        const caption = item.closest('figure')?.querySelector('.showcase-title');
        return (caption && caption.textContent.trim()) || item.getAttribute('data-title') || T('home.showcase.fallbackTitle', 'Sheldon showcase video');
    }

    function mount(item) {
        const id = item.getAttribute('data-yt');
        if (!/^[\w-]{11}$/.test(id)) {
            (item.closest('figure') || item).remove();
            return;
        }

        const img = document.createElement('img');
        img.loading = 'lazy';
        img.alt = '';
        img.addEventListener('error', () => { img.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`; }, { once: true });
        img.src = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;

        const title = videoTitle(item);
        const play = document.createElement('button');
        play.type = 'button';
        play.className = 'showcase-play';
        play.setAttribute('aria-label', T('home.showcase.play', `Play: ${title}`, { title }));
        if (item.closest('[data-clone]')) play.tabIndex = -1;
        play.innerHTML = playIcon;

        item.prepend(img);
        item.append(play);

        item.addEventListener('click', () => {
            if (item.querySelector('iframe')) return;
            if (track && track.contains(item)) track.classList.add('is-playing');
            const frame = document.createElement('iframe');
            frame.src = `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
            frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
            frame.allowFullscreen = true;
            frame.title = videoTitle(item);
            item.replaceChildren(frame);
        });
    }

    document.querySelectorAll('.yt-lazy[data-yt]').forEach(mount);

    // Keep the generated labels in sync when language.js changes the language.
    window.addEventListener('sheldon:lang', () => {
        document.querySelectorAll('.yt-lazy[data-yt]').forEach(item => {
            const title = videoTitle(item);
            const play = item.querySelector('.showcase-play');
            if (play) play.setAttribute('aria-label', T('home.showcase.play', `Play: ${title}`, { title }));
            const frame = item.querySelector('iframe');
            if (frame) frame.title = title;
        });
    });
})();
