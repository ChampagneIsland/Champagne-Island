/* Champagne Island: English / Spanish switch for every page.
   - The pages are written in English. i18n-es.js holds the Spanish for each piece of text
     (window.CI_ES), plus patterns for text that contains names, dates or numbers (window.CI_ES_PATTERNS).
   - Switching to Spanish swaps the text in place; switching back restores the original English.
   - Text added later by the page's scripts (reviews, bookings, owner page) is translated as it appears.
   - Elements marked data-ci (text the owner edits) are handled by content.js, and anything inside
     data-i18n-skip (like a guest's own review text) is never translated. */
(() => {
  const STORE = "ci-lang";
  const ES = window.CI_ES || {};
  const PATTERNS = (window.CI_ES_PATTERNS || []).map(([re, to]) => [new RegExp(re), to]);
  const INLINE = new Set(["A", "B", "STRONG", "EM", "I", "SPAN", "BR", "SMALL", "SUP", "SUB", "ABBR", "TIME", "U", "MARK", "S", "CODE"]);
  const SKIP = "script,style,noscript,svg,[data-ci],[data-i18n-skip]";
  const ATTRS = ["alt", "placeholder", "aria-label", "title"];
  const norm = s => s.replace(/\s+/g, " ").trim();
  const store = { get() { try { return localStorage.getItem(STORE); } catch (e) { return null; } },
                  set(v) { try { localStorage.setItem(STORE, v); } catch (e) {} } };

  let lang = store.get() || ((navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en");
  const origHTML = new WeakMap(), origText = new WeakMap(), origAttr = new WeakMap();
  let busy = false, origTitle = document.title;

  // English -> Spanish for one string (exact match first, then patterns)
  function tr(en) {
    const k = norm(en);
    if (!k) return null;
    if (Object.prototype.hasOwnProperty.call(ES, k)) return ES[k];
    for (const [re, to] of PATTERNS) {
      const m = k.match(re);
      if (m) return typeof to === "function" ? to(m, t) : k.replace(re, to);
    }
    return null;
  }
  // Public helper for scripts: t("Text") gives Spanish when Spanish is on (or the same text).
  function t(en) { return lang === "es" ? (tr(en) ?? en) : en; }

  const skipped = n => n.closest && n.closest(SKIP);
  // "Leaf block": an element with its own text whose children are only inline elements
  function isLeaf(e) {
    let hasText = false;
    for (const c of e.childNodes) {
      if (c.nodeType === 3) { if (c.data.trim()) hasText = true; }
      else if (c.nodeType === 1) {
        if (!INLINE.has(c.tagName) || c.querySelector("svg,img,input,select,textarea,button")) return false;
      }
    }
    return hasText;
  }
  // Swap the whole inner HTML only when inline children carry text (like a link inside a sentence)
  // and nothing inside is filled in by a script (ids, owner-edited text). Otherwise go text node by text node.
  const hasInlineEls = e => [...e.children].some(c => c.tagName !== "BR" && c.textContent.trim())
    && !e.querySelector("[id],[data-ci]");

  function translateEl(e) {
    if (e.nodeType !== 1 || skipped(e)) return;
    // keep form values in English even when the visible option text changes
    if (e.tagName === "OPTION" && !e.hasAttribute("value")) e.setAttribute("value", e.textContent.trim());
    for (const a of ATTRS) if (e.hasAttribute(a)) {
      let o = origAttr.get(e); if (!o) { o = {}; origAttr.set(e, o); }
      if (!(a in o)) o[a] = e.getAttribute(a);
      const v = lang === "es" ? tr(o[a]) : null;
      e.setAttribute(a, v ?? o[a]);
    }
    if (e.tagName === "TEXTAREA") return;   // placeholder done above; never touch what people type
    if (isLeaf(e) && hasInlineEls(e)) {
      if (!origHTML.has(e)) origHTML.set(e, e.innerHTML);
      const en = origHTML.get(e), es = lang === "es" ? tr(en) : null;
      if (es != null) { if (e.innerHTML !== es) e.innerHTML = es; return; }
      if (e.innerHTML !== en && lang !== "es") { e.innerHTML = en; return; }
      // no whole-sentence translation: fall through and translate the pieces one by one
    }
    for (const c of [...e.childNodes]) {
      if (c.nodeType === 3) {
        if (!c.data.trim()) continue;
        if (!origText.has(c)) origText.set(c, c.data);
        const en = origText.get(c), es = lang === "es" ? tr(en) : null;
        const want = es == null ? en : en.match(/^\s*/)[0] + es + en.match(/\s*$/)[0];
        if (c.data !== want) c.data = want;
      } else if (c.nodeType === 1) translateEl(c);
    }
  }

  function translateAll(root = document.body) {
    busy = true;
    try {
      translateEl(root);
      const m = document.querySelector('meta[name="description"]');
      if (m) { if (!m.dataset.en) m.dataset.en = m.content; m.content = lang === "es" ? (tr(m.dataset.en) ?? m.dataset.en) : m.dataset.en; }
      document.title = lang === "es" ? (tr(origTitle) ?? origTitle) : origTitle;
      document.documentElement.lang = lang;
      document.querySelectorAll(".lang-toggle").forEach(b => {
        b.textContent = lang === "es" ? "EN" : "ES";
        b.setAttribute("aria-label", lang === "es" ? "Switch to English" : "Cambiar a español");
        b.title = b.getAttribute("aria-label");
      });
    } finally { busy = false; if (typeof obs !== "undefined") obs.takeRecords(); }
  }

  // Watch for text the page's scripts add or change later
  const obs = new MutationObserver(list => {
    if (busy) return;
    const roots = new Set();
    for (const m of list) {
      if (m.type === "characterData") {
        const n = m.target; if (origText.get(n) !== n.data) origText.delete(n);
        if (n.parentElement) roots.add(n.parentElement);
      } else if (m.type === "childList") {
        if (m.target.nodeType === 1) { origHTML.delete(m.target); roots.add(m.target); }
      } else if (m.type === "attributes") {
        const o = origAttr.get(m.target); if (o && m.attributeName in o) delete o[m.attributeName];
        roots.add(m.target);
      }
    }
    if (document.title !== (lang === "es" ? (tr(origTitle) ?? origTitle) : origTitle)) origTitle = document.title;
    busy = true;
    try {
      roots.forEach(r => { if (r.isConnected) translateEl(r); });
      document.title = lang === "es" ? (tr(origTitle) ?? origTitle) : origTitle;
    } finally { busy = false; obs.takeRecords(); }  // ignore the changes we just made ourselves
  });

  function setLang(l) {
    lang = l === "es" ? "es" : "en"; store.set(lang);
    translateAll();
    document.dispatchEvent(new CustomEvent("ci-lang", { detail: lang }));
  }

  // The switch: in the site menu, the owner page menu and the sign-in form
  function addToggles() {
    const mk = cls => { const b = document.createElement("button"); b.type = "button"; b.className = "lang-toggle " + cls; b.onclick = () => setLang(lang === "es" ? "en" : "es"); return b; };
    const menu = document.querySelector(".nav .menu");
    if (menu && !menu.querySelector(".lang-toggle")) {
      const li = document.createElement("li"); li.className = "lang-li"; li.append(mk("in-menu"));
      const book = menu.querySelector("li > a.btn"); book ? book.parentElement.before(li) : menu.append(li);
    }
    const foot = document.querySelector("#side-nav .footrow");
    if (foot && !foot.querySelector(".lang-toggle")) foot.prepend(mk("ghost"));
    const login = document.querySelector("#login-form .back");
    if (login && !login.parentElement.querySelector(".lang-toggle")) login.after(mk("on-login"));
  }

  // For the extraction tool (not used by visitors)
  function collect() {
    const out = new Set(), add = s => { s = norm(s || ""); if (s && /[A-Za-z]/.test(s)) out.add(s); };
    const walk = e => {
      if (e.nodeType !== 1 || skipped(e)) return;
      ATTRS.forEach(a => e.hasAttribute(a) && add(e.getAttribute(a)));
      if (e.tagName === "TEXTAREA") return;
      if (isLeaf(e) && hasInlineEls(e)) add(e.innerHTML);
      e.childNodes.forEach(c => c.nodeType === 3 ? add(c.data) : walk(c));
    };
    walk(document.body); add(document.title);
    const m = document.querySelector('meta[name="description"]'); if (m) add(m.content);
    return [...out];
  }

  window.CI_I18N = { t, tr, get lang() { return lang; }, setLang, collect,
                     locale: () => (lang === "es" ? "es-ES" : "en-GB"), refresh: () => translateAll() };

  addToggles();
  if (!window.CI_I18N_EXTRACT) {
    translateAll();
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  document.documentElement.classList.remove("es-wait");
})();
