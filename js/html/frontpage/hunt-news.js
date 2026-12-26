import Api from "../../util/backend.js";

// Front-page news pill for the seasonal hunt. Asks the backend's public
// /hunt/info (only real hunts, never test mode) and stays invisible otherwise.

const HUNT_LOOK = {
    halloween: { emoji: "🎃", title: "Halloween", color: "#ff8a2a" },
    christmas: { emoji: "🎁", title: "Christmas", color: "#e5484d" },
    easter:    { emoji: "🥚", title: "Easter",    color: "#b48ce8" },
    summer:    { emoji: "🐚", title: "Summer",    color: "#f5b942" }
};

const HUNT_CSS = `
.hunt-pill{position:relative;display:inline-flex;align-items:center;gap:.6rem;max-width:100%;min-width:0;box-sizing:border-box;margin-bottom:1.3rem;padding:0;border:0;border-radius:0;background:none;color:#f6f1e8;font-size:.79rem;font-weight:600;letter-spacing:-.005em;text-align:start;cursor:pointer;animation:huntPillIn .7s cubic-bezier(.22,1,.36,1) both;transition:transform .25s ease}
.hunt-pill:hover{transform:translateY(-1px)}
@keyframes huntPillIn{from{opacity:0;transform:translateY(-10px) scale(.97)}}
.hunt-pill .hp-emoji{flex:none;font-size:1.05rem;line-height:1;filter:drop-shadow(0 4px 10px color-mix(in srgb,var(--hc) 55%,transparent))}
.hunt-pill .hp-text{min-width:0;white-space:normal;overflow-wrap:break-word;line-height:1.35}
.hunt-pill .hp-text b{color:#fff;font-weight:700}
/* Each phrase is one unbreakable unit; lines may only break at the "·" separators. */
.hunt-pill .hp-seg{white-space:nowrap}
.hunt-pill .hp-go{flex:none;white-space:nowrap;display:inline-flex;align-items:center;gap:.3rem;padding:.32rem .7rem;border-radius:999px;background:linear-gradient(120deg,color-mix(in srgb,var(--hc) 88%,#fff),var(--hc));color:#170e05;font-size:.65rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;transition:transform .25s ease}
.hunt-pill:hover .hp-go{transform:translateX(2px)}
/* Narrow screens: the copy takes the full first row and the button drops to its
   own row below, instead of squeezing the text into a skinny column. */
@media (max-width:640px){.hunt-pill{flex-wrap:wrap;align-items:flex-start;gap:.55rem .45rem;font-size:.735rem}.hunt-pill .hp-emoji{margin-top:.1rem}.hunt-pill .hp-text{flex:1 1 calc(100% - 3rem);line-height:1.35}.hunt-pill .hp-go{margin-inline-start:auto}}
@media (max-width:380px){.hunt-pill{gap:.45rem;font-size:.7rem}.hunt-pill .hp-go{padding:.3rem .6rem;font-size:.62rem}}

.hunt-modal{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:1.1rem;background:rgba(4,4,5,.72);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);animation:huntFade .25s ease}
.hunt-modal.out{animation:huntFadeOut .2s ease forwards}
@keyframes huntFade{from{opacity:0}}
@keyframes huntFadeOut{to{opacity:0}}
.hunt-card{position:relative;width:min(520px,100%);max-height:100%;overflow-y:auto;overflow-x:hidden;border-radius:20px;background:#101010;border:1px solid rgba(255,255,255,.09);box-shadow:0 30px 80px rgba(0,0,0,.55);color:#f4efe7;animation:huntCardIn .38s cubic-bezier(.22,1,.36,1)}
@keyframes huntCardIn{from{opacity:0;transform:translateY(16px) scale(.97)}}
.hunt-card .hc-hero{position:relative;padding:1.6rem 1.5rem 1.2rem}
.hunt-card .hc-x{position:absolute;top:.9rem;right:.9rem;z-index:2;width:2rem;height:2rem;border:0;border-radius:999px;background:transparent;color:#8a8a8a;font-size:1.2rem;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:color .2s}
.hunt-card .hc-x:hover{color:#fff}
.hunt-card .hc-emoji{display:block;font-size:1.9rem;line-height:1;margin-bottom:.55rem}
.hunt-card .hc-kicker{display:inline-block;font-size:.62rem;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#c7b18f;margin-bottom:.5rem}
.hunt-card h3{position:relative;z-index:1;font-family:'Space Grotesk',Inter,system-ui,sans-serif;font-size:1.6rem;font-weight:600;letter-spacing:-.025em;line-height:1.12;color:#fff;margin:0 0 .5rem}
.hunt-card .hc-lead{position:relative;z-index:1;font-size:.9rem;color:#9c9386;line-height:1.55;margin-bottom:0}
.hunt-card .hc-lead b{color:#fff}
.hunt-card .hc-body{padding:0 1.5rem 1.4rem}
.hunt-card .hc-reward{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.9rem 1rem;border-radius:12px;background:#151515;border:1px solid rgba(255,255,255,.07);margin-bottom:1rem}
.hunt-card .hc-reward .r-l{font-size:.72rem;color:#948b7e;line-height:1.45}
.hunt-card .hc-reward .r-l b{display:block;font-size:.82rem;color:#fff;font-weight:700}
.hunt-card .hc-reward .r-r{font-family:'Space Grotesk',sans-serif;font-size:1.15rem;font-weight:700;color:#e8d3b0;white-space:nowrap}
.hunt-card ul{list-style:none;padding:0;margin:0 0 1.1rem;display:flex;flex-direction:column;gap:.5rem}
.hunt-card li{display:flex;gap:.8rem;padding:.8rem .9rem;border-radius:12px;background:#141414;border:1px solid rgba(255,255,255,.06);font-size:.8rem;color:#9c9488;line-height:1.5}
.hunt-card li b{display:block;color:#f6f1e8;font-size:.84rem;margin-bottom:.1rem;font-weight:600}
.hunt-card li .n{flex:none;width:1.5rem;height:1.5rem;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:.68rem;font-weight:800;color:#c7b18f;background:rgba(199,177,143,.1);border:1px solid rgba(199,177,143,.22)}
.hunt-card .hc-btns{display:flex;gap:.6rem}
.hunt-card .hc-btns button{flex:1;padding:.85rem 1rem;border-radius:999px;font-size:.72rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;cursor:pointer;font-family:inherit;transition:background .2s ease,border-color .2s ease,color .2s ease,transform .2s ease}
.hunt-card .hc-dl{border:0;background:#f5f5f5;color:#0a0a0a}
.hunt-card .hc-dl:hover{background:#fff;transform:translateY(-1px)}
.hunt-card .hc-dc{background:transparent;color:#f1ece4;border:1px solid rgba(255,255,255,.16)}
.hunt-card .hc-dc:hover{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.26)}
.hunt-card .hc-foot{display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-top:.9rem;font-size:.7rem;color:#7d7467}
@media (prefers-reduced-motion:reduce){.hunt-pill,.hunt-card,.hunt-modal{animation:none}}
`;

// Translate JS-rendered pill and modal text. Falls back to the English literal
// while the language bundle is missing or a key is not defined yet, so a raw
// home.* key never reaches the page.
function T(key, fallback, vars)
{
    try { return window.SheldonLang && SheldonLang.tf ? SheldonLang.tf(key, vars, fallback) : fallback; }
    catch(e) { return fallback; }
}

function escHtml(s)
{
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function huntSeason(info, look)
{
    return T("home.hunt.season." + info.season, look.title);
}

function huntItems(info)
{
    const item = String(info.item || "item").trim();
    const slug = item.toLowerCase().replace(/[^a-z0-9_]/g, "");
    return T("home.hunt.items." + slug, item + "s");
}

function huntDuration(h)
{
    h = Number(h) || 0;
    if(h > 0 && h % 24 === 0)
    {
        const n = h / 24;
        return n === 1 ? T("home.hunt.day", "1 day", { n }) : T("home.hunt.days", "{n} days", { n });
    }
    return h === 1 ? T("home.hunt.hour", "1 hour", { n: h }) : T("home.hunt.hours", "{n} hours", { n: h });
}

function huntAdj(h)
{
    h = Number(h) || 0;
    return h > 0 && h % 24 === 0
        ? T("home.hunt.adj.day", "{n}-day", { n: h / 24 })
        : T("home.hunt.adj.hours", "{n}-hour", { n: h });
}

function huntLeftParts(ts)
{
    const ms = Math.max(0, ts - Date.now());
    return { d: Math.floor(ms / 86400000), h: Math.floor(ms % 86400000 / 3600000), m: Math.floor(ms % 3600000 / 60000) };
}

function huntLeft(ts)
{
    const p = huntLeftParts(ts);
    if(p.d > 0) return T("home.hunt.left.dh", "{d}d {h}h left", p);
    if(p.h > 0) return T("home.hunt.left.hm", "{h}h {m}m left", p);
    return T("home.hunt.left.m", "{m}m left", p);
}

function huntLocale()
{
    try
    {
        const code = window.SheldonLang && SheldonLang.get ? SheldonLang.get() : "en";
        return code && code !== "en" ? code : undefined;
    }
    catch(e) { return undefined; }
}

function huntEnds(ts)
{
    return new Date(ts - 1).toLocaleDateString(huntLocale(), { month: "long", day: "numeric" });
}

function huntModalInner(info, look)
{
    const ends = huntEnds(info.endsAt);
    const season = huntSeason(info, look);
    const reward = huntDuration(info.rewardHours);
    const giftAdj = huntAdj(info.giftHours);
    const items = huntItems(info);
    return `
            <div class="hc-hero">
                <button class="hc-x" type="button" aria-label="${escHtml(T("home.hunt.closeAria", "Close"))}">×</button>
                <div class="hc-emoji">${look.emoji}</div>
                <div class="hc-kicker">${T("home.hunt.kicker", "{season} hunt · ends {date}", { season, date: ends })}</div>
                <h3 id="hunt-card-title">${T("home.hunt.modal.title", "{n} {items} are hidden in the Loader.", { n: info.total, items })}</h3>
                <p class="hc-lead">${T("home.hunt.modal.lead", "Find every one before <b>{date}</b> and the reward is yours. Miss one and the hunt resets for you next session – no second chances on the same run.", { date: ends })}</p>
            </div>
            <div class="hc-body">
                <div class="hc-reward">
                    <div class="r-l"><b>${T("home.hunt.modal.rewardTitle", "Complete the hunt")}</b>${T("home.hunt.modal.rewardDesc", "+{reward} on your key, or a {adj} key to gift", { reward, adj: giftAdj })}</div>
                    <div class="r-r">+${reward}</div>
                </div>
                <ul>
                    <li><span class="n">1</span><div><b>${T("home.hunt.modal.step1.title", "They hide under buttons")}</b>${T("home.hunt.modal.step1.desc", "Hover buttons, tabs and menu items in the Loader. The {items} only peek out while your pointer is on them.", { items })}</div></li>
                    <li><span class="n">2</span><div><b>${T("home.hunt.modal.step2.title", "Some are in plain sight")}</b>${T("home.hunt.modal.step2.desc", "Small and faint somewhere on a page. Some are fakes, and every spot moves each time the Loader opens.")}</div></li>
                    <li><span class="n">3</span><div><b>${T("home.hunt.modal.step3.title", "Get rewarded once")}</b>${T("home.hunt.modal.step3.desc", "Free time on your key – or a {adj} key for a friend if yours is lifetime – plus the {role} role on Discord.", { adj: giftAdj, role: info.role })}</div></li>
                </ul>
                <div class="hc-btns">
                    <button class="hc-dl" type="button">${T("home.hunt.modal.download", "Download Loader")}</button>
                    <button class="hc-dc" type="button">${T("home.hunt.modal.discord", "Join Discord")}</button>
                </div>
                <div class="hc-foot"><span>${T("home.hunt.modal.foot", "One reward per Discord account")}</span><span>${huntLeft(info.endsAt)}</span></div>
            </div>`;
}

let activeHunt = null;      // { info, look, pill }
let huntModalState = null;  // { wrap, info, look }

function openHuntModal(info, look, pill)
{
    if(document.querySelector(".hunt-modal")) return;
    if(pill && pill._huntTimer) clearInterval(pill._huntTimer);
    const wrap = document.createElement("div");
    wrap.className = "hunt-modal";
    wrap.style.setProperty("--hc", look.color);
    wrap.innerHTML = `<div class="hunt-card" role="dialog" aria-modal="true" aria-labelledby="hunt-card-title">${huntModalInner(info, look)}</div>`;
    document.body.appendChild(wrap);
    document.body.style.overflow = "hidden";

    const close = () =>
    {
        if(wrap.classList.contains("out")) return;
        wrap.classList.add("out");
        document.body.style.overflow = "";
        document.removeEventListener("keydown", onKey);
        setTimeout(() => wrap.remove(), 220);
        if(huntModalState && huntModalState.wrap === wrap) huntModalState = null;
        if(pill) pill._huntTimer = setInterval(() => refreshPill(pill, info, look), 30000);
    };
    const onKey = e => { if(e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    wrap.addEventListener("click", e =>
    {
        if(e.target === wrap) { close(); return; }
        const btn = e.target && e.target.closest ? e.target.closest("button") : null;
        if(!btn) return;
        if(btn.classList.contains("hc-x")) { close(); return; }
        if(btn.classList.contains("hc-dl"))
        {
            close();
            document.getElementById("hero-cta")?.click();
            return;
        }
        if(btn.classList.contains("hc-dc"))
        {
            if(typeof window.RedirectToPlatform === "function") window.RedirectToPlatform("discord_invite");
        }
    });
    huntModalState = { wrap, info, look };
}

function refreshPill(pill, info, look)
{
    const slot = pill.querySelector(".hp-left");
    if(slot) slot.textContent = huntLeft(info.endsAt);
    const p = huntLeftParts(info.endsAt);
    if(p.d === 0 && p.h === 0 && p.m === 0)
    {
        if(pill._huntTimer) clearInterval(pill._huntTimer);
        pill.remove();
    }
}

function renderPill(pill, info, look)
{
    // A no-break space glues the "·" to the phrase before it, the plain space
    // after it is the only break opportunity – so a wrap never splits a phrase.
    const sep = `<span class="hp-sep">&nbsp;· </span>`;
    pill.innerHTML = `<span class="hp-emoji">${look.emoji}</span>` +
        `<span class="hp-text"><b class="hp-seg">${T("home.hunt.pill.season", "{season} hunt", { season: huntSeason(info, look) })}</b>${sep}<span class="hp-seg">${T("home.hunt.pill.win", "win {duration} free", { duration: huntDuration(info.rewardHours) })}</span>${sep}<span class="hp-seg hp-left">${huntLeft(info.endsAt)}</span></span>` +
        `<span class="hp-go">${T("home.hunt.pill.how", "How it works →")}</span>`;
}

async function LoadHuntNews()
{
    const title = document.querySelector("section .hacker-text");
    if(!title) return;

    let info;
    try
    {
        const apiUrl = await Api.GetApiUrl();
        const res = await fetch(`${apiUrl}/hunt/info`);
        info = await res.json();
    }
    catch(e)
    {
        return;
    }
    if(!info || !info.active) return;
    const look = HUNT_LOOK[info.season];
    if(!look) return;

    if(!document.getElementById("hunt-news-css"))
    {
        const style = document.createElement("style");
        style.id = "hunt-news-css";
        style.textContent = HUNT_CSS;
        document.head.appendChild(style);
    }

    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "hunt-pill";
    pill.style.setProperty("--hc", look.color);
    renderPill(pill, info, look);
    pill.addEventListener("click", () => openHuntModal(info, look, pill));
    pill._huntTimer = setInterval(() => refreshPill(pill, info, look), 30000);
    activeHunt = { info, look, pill };
    title.parentElement.insertBefore(pill, title);
}

// Language switch: re-render the pill copy and any open modal in place while
// the countdown timers keep running.
window.addEventListener("sheldon:lang", () =>
{
    if(activeHunt && activeHunt.pill && activeHunt.pill.isConnected)
    {
        renderPill(activeHunt.pill, activeHunt.info, activeHunt.look);
    }
    if(huntModalState && huntModalState.wrap && huntModalState.wrap.isConnected && !huntModalState.wrap.classList.contains("out"))
    {
        const card = huntModalState.wrap.querySelector(".hunt-card");
        if(card) card.innerHTML = huntModalInner(huntModalState.info, huntModalState.look);
    }
});

LoadHuntNews();
