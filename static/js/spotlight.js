/* Spotlight: present a page like a slideshow. Everything dims except the section
   under the pointer; dimmed videos pause and carousels hold. Toggle with any
   [data-spotlight-toggle] button (the page's footer) or the "f" key.

   Sections:
   - Pages with section[role=main] (tuallen.github.io): a heading and the blocks after
     it light together; each table row (highlight card, experience entry) is its own
     section; the sidebar never dims.
   - Project pages (Bulma <section>s): each <section> is a section; a section with
     several <h3> subsections splits into one section per subsection.

   Self-contained: injects its own CSS, needs no other script, and does nothing
   until it is turned on. */
(() => {
  "use strict";
  if (window.__spotlight) return;
  window.__spotlight = true;

  const DIM = 0.15;
  const CSS = `
    .spot-unit { transition: opacity .35s ease; }
    html.spotlight-on .spot-unit:not(.spot-lit) { opacity: ${DIM}; }
    tr.spot-unit { transition: opacity .35s ease, border-color .35s ease; }
    html.spotlight-on tr.spot-unit:not(.spot-lit) { border-bottom-color: transparent; }
    [data-spotlight-toggle] svg { width: 1.1em; height: 1.1em; vertical-align: -0.18em; overflow: visible; transform: rotate(45deg); }
    [data-spotlight-toggle] .spot-rays { opacity: 0; transform: scale(.6); transform-origin: 12px 8px; transition: opacity .25s ease, transform .25s ease; }
    [data-spotlight-toggle][aria-pressed="true"] .spot-rays { opacity: 1; transform: scale(1); }
    [data-spotlight-toggle][aria-pressed="true"] svg { filter: drop-shadow(0 0 4px currentColor); }
    /* Hover matches the neighbouring footer icons, and the beam flickers on as a hint. */
    [data-spotlight-toggle], [data-spotlight-toggle] svg { transition: color .3s ease, filter .3s ease, transform .3s ease; }
    [data-spotlight-toggle]:hover .spot-rays, [data-spotlight-toggle]:focus-visible .spot-rays { opacity: .6; transform: scale(.85); }
    footer:not(.footer) [data-spotlight-toggle]:hover svg { color: var(--accent-hover); transform: rotate(45deg) scale(1.15); filter: drop-shadow(0 2px 6px var(--accent-shadow)); }
    .colophon [data-spotlight-toggle]:hover { transform: translateY(-3px); filter: drop-shadow(0 3px 6px var(--shadow-glow)); }
    [data-spotlight-toggle][aria-pressed="true"]:hover .spot-rays { opacity: 1; transform: scale(1); }
    /* Phones and touch screens show too little of the page for a spotlight to help. */
    @media (hover: none), (max-width: 768px) {
      [data-spotlight-toggle], .spot-sep { display: none !important; }
    }
    @media (prefers-reduced-motion: reduce) {
      .spot-unit, tr.spot-unit, [data-spotlight-toggle], [data-spotlight-toggle] svg, [data-spotlight-toggle] .spot-rays { transition: none; }
    }`;
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="spot-rays" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"><path d="M12 1v3.2"/><path d="M6.4 2.8l1.7 2.5"/><path d="M17.6 2.8l-1.7 2.5"/><path d="M3.4 7.2l2.7 1"/><path d="M20.6 7.2l-2.7 1"/></g><path d="M7.5 8h9l-2 4.2h-5Z" fill="currentColor"/><rect x="9.5" y="12.2" width="5" height="10.3" rx="1" fill="currentColor"/></svg>';

  let on = false, lit = [], ready = false;

  // ---- Grouping -------------------------------------------------------------
  const isHeading = el => /^H[1-3]$/.test(el.tagName);
  function outermost(list) {
    return list.filter(el => !list.some(other => other !== el && other.contains(el)));
  }
  function groupByHeadings(blocks) {
    const groups = [];
    let current = null;
    blocks.forEach(el => {
      const card = el.tagName === "TR";
      if (!current || isHeading(el) || (card && !current.justHeading) || (!card && current.hasCard)) {
        current = {members: [], justHeading: isHeading(el), hasCard: false};
        groups.push(current);
      } else {
        current.justHeading = false;
      }
      current.members.push(el);
      if (card) current.hasCard = true;
    });
    return groups.map(g => g.members);
  }
  function mainPageGroups(main) {
    const blocks = outermost([...main.querySelectorAll(
      ":scope > :is(h1, h2, h3, p, ul, ol, figure, iframe, div:not([class^='gap'])), :scope table > tbody > tr, :scope table > tr")]);
    return groupByHeadings(blocks);
  }
  function projectGroups() {
    const groups = [];
    document.querySelectorAll("section").forEach(section => {
      if (section.parentElement.closest("section")) return;
      const subs = [...section.querySelectorAll("h3")];
      const parent = subs.length > 1 && subs.every(h => h.parentElement === subs[0].parentElement) && subs[0].parentElement;
      if (!parent) { groups.push([section]); return; }
      // Split the subsection container at each <h3>; anything before the first <h3>
      // (the section's own heading and intro) is the first slide.
      let current = [];
      [...parent.children].forEach(child => {
        if (child.tagName === "H3" && current.length) { groups.push(current); current = []; }
        current.push(child);
      });
      if (current.length) groups.push(current);
    });
    return groups;
  }

  // Styles go in at once (the toggle icon needs them before first use).
  const style = document.createElement("style");
  style.textContent = CSS;
  (document.head || document.documentElement).appendChild(style);

  function prepare() {
    const main = document.querySelector("section[role=main]");
    const groups = main ? mainPageGroups(main) : projectGroups();
    groups.forEach(members => members.forEach(el => {
      el.classList.add("spot-unit");
      el.spotGroup = members;
    }));
    patchPlay();
    ready = true;
  }

  // ---- Lighting -------------------------------------------------------------
  function light(group) {
    lit.forEach(el => el.classList.remove("spot-lit"));
    lit = group.slice();
    lit.forEach(el => el.classList.add("spot-lit"));
    freeze();
  }
  // Work happens only when the pointer crosses into a different section.
  document.addEventListener("mousemove", event => {
    if (!on) return;
    const unit = event.target.closest && event.target.closest(".spot-unit");
    if (unit && !lit.includes(unit)) light(unit.spotGroup);
  }, {passive: true});

  // ---- Media: dimmed sections stop moving -------------------------------------
  function blocked(el) {
    if (!on) return false;
    const unit = el.closest(".spot-unit");
    return !!unit && !unit.classList.contains("spot-lit");
  }
  function patchPlay() {
    const proto = HTMLMediaElement.prototype, play = proto.play;
    proto.play = function () {
      if (blocked(this)) { this.dataset.spotPaused = "1"; return Promise.resolve(); }
      return play.apply(this, arguments);
    };
  }
  function freeze() {
    document.querySelectorAll("video").forEach(v => {
      if (blocked(v)) {
        if (!v.paused) { v.pause(); v.dataset.spotPaused = "1"; }
      } else if (v.dataset.spotPaused) {
        delete v.dataset.spotPaused;
        v.play().catch(() => {});
      }
    });
    document.querySelectorAll(".slideshow").forEach(c => {
      if (blocked(c)) {
        if (!c.dataset.spotHeld) { c.dataset.spotHeld = "1"; c.dispatchEvent(new MouseEvent("mouseenter")); }
      } else if (c.dataset.spotHeld) {
        delete c.dataset.spotHeld;
        if (!c.matches(":hover")) c.dispatchEvent(new MouseEvent("mouseleave"));
      }
    });
  }

  // ---- Toggle ---------------------------------------------------------------
  function syncButtons() {
    document.querySelectorAll("[data-spotlight-toggle]").forEach(button => {
      if (!button.dataset.spotIcon) {
        button.insertAdjacentHTML("afterbegin", ICON);
        button.dataset.spotIcon = "1";
        // Wrap the "·" before the button so it hides with it on small screens.
        const prev = button.previousSibling;
        if (prev && prev.nodeType === 3 && prev.textContent.includes("\u00b7")) {
          const i = prev.textContent.lastIndexOf("\u00b7");
          const tail = prev.splitText(i);
          tail.splitText(1);
          const sep = document.createElement("span");
          sep.className = "spot-sep";
          tail.replaceWith(sep);
          sep.appendChild(tail);
        }
      }
      button.setAttribute("aria-pressed", String(on));
      button.setAttribute("aria-label", on ? "Turn off spotlight" : "Turn on spotlight");
    });
  }
  function set(value) {
    if (!ready) prepare();
    on = value;
    document.documentElement.classList.toggle("spotlight-on", on);
    if (!on) { lit.forEach(el => el.classList.remove("spot-lit")); lit = []; }
    freeze();
    syncButtons();
  }
  // Delegated, so a toggle in a footer injected later (tuallen.github.io) still works.
  document.addEventListener("click", event => {
    const button = event.target.closest && event.target.closest("[data-spotlight-toggle]");
    if (!button) return;
    event.preventDefault();
    set(!on);
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "f" || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (matchMedia("(hover: none), (max-width: 768px)").matches) return;
    const t = event.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    set(!on);
  });
  // Draw the icon in toggles present now and in any injected later.
  const draw = () => syncButtons();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", draw); else draw();
  // A footer injected after load (tuallen.github.io) gets its icon too; stop watching
  // once every toggle has one, or after the page settles.
  const watcher = new MutationObserver(() => {
    if (document.querySelector("[data-spotlight-toggle]:not([data-spot-icon])")) draw();
    if (document.querySelector("[data-spotlight-toggle]")) watcher.disconnect();
  });
  watcher.observe(document.documentElement, {childList: true, subtree: true});
  addEventListener("load", () => setTimeout(() => watcher.disconnect(), 3000));
})();
