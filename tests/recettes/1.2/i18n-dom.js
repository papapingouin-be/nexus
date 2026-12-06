/* NEXUS 1.2 — langue de l'interface (couche page).
   Le code de NEXUS écrit toujours en français (langue de référence) ; quand une autre langue est choisie, chaque texte
   affiché est traduit au moment où il apparaît (MutationObserver, avant l'affichage), puis rétabli à l'identique au retour
   au français. Aucun calcul, aucune donnée envoyée aux modèles, aucun fichier exporté n'est modifié.
   Jamais traduits : sorties et entrées des modèles, textes saisis, documents et passages, tokens, JSON, mesures. */
const I18N = (() => {
  const LS = 'nexus.lang', LSP = 'nexus.langpack', REF = 'fr';
  const ATTRS = ['title', 'placeholder', 'aria-label', 'data-end'];
  // zones de données : jamais traduites (texte du modèle, saisies, documents, tokens, journaux techniques)
  const SKIP_DEEP = 'script,style,textarea,input,select#langSel,code,pre:not([data-i18n]),[data-i18n-off=""],#output>.prev,#tokStrip,#eTokStrip,.toks,.pc,#decBody .fr,#cOut,#inStrip,#ctxStrip,#bigPiece,#eTokBig,.simt .tx,.exCos th,.exRun .out';
  const SKIP_SELF = '#output,.psg,.psg>u';   // le texte posé directement dans ces éléments est une donnée
  const packs = {...NEXUS_LANGS};
  const st = {lang: REF, T: null, on: false, miss: new Map(), n: 0};
  const orig = new WeakMap(), outT = new WeakMap(), origA = new WeakMap();
  // ----- fichiers de langue -----
  function check(p) {
    const err = [];
    if (!p || p.format !== 'nexus-lang') err.push('format « nexus-lang » attendu');
    else {
      if (p.version !== 1) err.push('version ' + p.version + ' non prise en charge (1 attendue)');
      if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(p.lang || '')) err.push('code de langue invalide');
      if (!p.name) err.push('nom de langue manquant');
      if (!p.strings || typeof p.strings !== 'object') err.push('« strings » manquant');
      else {
        const ref = packs[REF].strings, miss = Object.keys(ref).filter(k => typeof p.strings[k] !== 'string' || !p.strings[k].trim());
        const extra = Object.keys(p.strings).filter(k => !(k in ref));
        if (miss.length) err.push(miss.length + ' clé(s) manquante(s) : ' + miss.slice(0, 5).join(', ') + (miss.length > 5 ? '…' : ''));
        if (extra.length) err.push(extra.length + ' clé(s) inconnue(s) : ' + extra.slice(0, 5).join(', ') + (extra.length > 5 ? '…' : ''));
        const ph = Object.keys(ref).filter(k => ref[k].includes('{}') && typeof p.strings[k] === 'string' && !p.strings[k].includes('{}'));
        if (ph.length) err.push(ph.length + ' clé(s) sans le repère {} : ' + ph.slice(0, 5).join(', '));
      }
    }
    return err;
  }
  // ----- parcours du document -----
  const skipT = el => !el || el.closest(SKIP_DEEP) || el.matches(SKIP_SELF);
  // attributs : un champ de saisie garde son texte, mais son indication (placeholder, title) est de l'interface
  const skipA = (el, a) => (el.matches('textarea,input') ? el.parentElement && el.parentElement.closest(SKIP_DEEP) : el.closest(SKIP_DEEP)) || (el.getAttribute('data-i18n-off') || '').split(' ').includes(a);
  const isData = s => { const t = s.trim(); if (/^[{[]/.test(t)) { try { JSON.parse(t); return true; } catch {} } return /^<\|?[a-z_]+\|?>/i.test(t); };
  function trText(n) {
    if (!st.on) return;
    const cur = n.data; if (outT.get(n) === cur) return;   // déjà traduit par nous
    const p = n.parentElement; if (skipT(p) || isData(cur)) return;
    if (p.closest('pre[data-i18n]')) {   // journaux : ligne par ligne
      const lines = cur.split('\n'); let ch = false;
      const res = lines.map(l => { const r = st.T.tr(l); if (r != null) { ch = true; return r; } return l; });
      if (ch) { orig.set(n, cur); const v = res.join('\n'); outT.set(n, v); n.data = v; }
      return;
    }
    const r = st.T.tr(cur); st.n++;
    if (r == null) { if (/[à-ÿœ]/i.test(cur)) st.miss.set(cur.trim().slice(0, 200), (st.miss.get(cur.trim().slice(0, 200)) || 0) + 1); return; }
    if (r === cur) return;
    orig.set(n, cur); outT.set(n, r); n.data = r;
  }
  function trAttr(el, a) {
    if (!st.on || !el.hasAttribute(a)) return;
    const cur = el.getAttribute(a); let m = origA.get(el); if (m && m[a] && m[a][1] === cur) return;
    if (skipA(el, a) || isData(cur)) return;
    const r = st.T.tr(cur); if (r == null || r === cur) return;
    if (!m) { m = {}; origA.set(el, m); } m[a] = [cur, r]; el.setAttribute(a, r);
  }
  function walk(n) {
    if (n.nodeType === 3) { trText(n); return; }
    if (n.nodeType !== 1) return;
    for (const a of ATTRS) if (n.hasAttribute(a)) trAttr(n, a);
    if (n.matches(SKIP_DEEP)) return;
    for (let c = n.firstChild; c; c = c.nextSibling) walk(c);
  }
  const mo = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'characterData') trText(m.target);
      else if (m.type === 'attributes') trAttr(m.target, m.attributeName);
      else for (const n of m.addedNodes) walk(n);
    }
  });
  function restore(n) {   // retour au texte d'origine (français)
    if (n.nodeType === 3) { if (orig.has(n) && outT.get(n) === n.data) n.data = orig.get(n); orig.delete(n); outT.delete(n); return; }
    if (n.nodeType !== 1) return;
    const m = origA.get(n); if (m) { for (const a in m) if (n.getAttribute(a) === m[a][1]) n.setAttribute(a, m[a][0]); origA.delete(n); }
    for (let c = n.firstChild; c; c = c.nextSibling) restore(c);
  }
  // ----- choix de la langue -----
  function set(code, save = true) {
    if (!packs[code]) code = REF;
    if (st.on) { mo.disconnect(); st.on = false; restore(document.body); }
    st.lang = code; st.miss.clear();
    document.documentElement.lang = code;
    if (save) { try { if (code === REF) localStorage.removeItem(LS); else localStorage.setItem(LS, code); } catch {} }
    if (code !== REF) {
      st.T = nexusI18nCore(packs[REF].strings, packs[code].strings, {polish: NEXUS_POLISH[code] || (s => s)});
      st.on = true; walk(document.body);
      mo.observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS});
    } else st.T = null;
    renderSel();
  }
  function options(pre = '') {   // une option par langue, chacune écrite dans sa propre langue
    return Object.values(packs).map(p => '<option value="' + p.lang + '"' + (p.lang === st.lang ? ' selected' : '') + ' title="' + esc(p.name) + '">' + pre + esc(p.lang.toUpperCase()) + ' · ' + esc(p.name) + '</option>').join('');
  }
  function renderSel() {
    const s = document.getElementById('langSel'); if (!s) return;
    s.innerHTML = options('🌐 ') + '<option value="*">⇡ …</option>';
    s.title = st.lang === REF ? 'Langue de l\'interface · ⇡ … : importer un fichier de langue (nexus-lang)' : st.T.tr('Langue de l\'interface · ⇡ … : importer un fichier de langue (nexus-lang)') || '';
  }
  function importFile(file) {
    const done = (ok, msg) => { hint(msg, ok ? '' : 'err'); renderSel(); };
    file.text().then(t => {
      let p; try { p = JSON.parse(t); } catch (e) { return done(false, 'Fichier de langue refusé : JSON illisible (' + e.message + ').'); }
      const err = check(p); if (err.length) return done(false, 'Fichier de langue refusé : ' + err.join(' ; ') + '.');
      if (p.lang === REF) return done(false, 'Fichier de langue refusé : le français est la langue de référence intégrée.');
      packs[p.lang] = p; try { localStorage.setItem(LSP, JSON.stringify(p)); } catch {}
      set(p.lang); done(true, 'Langue importée : ' + p.name + ' (' + p.lang + ', ' + Object.keys(p.strings).length + ' clés).');
    });
  }
  function init() {
    try { const p = JSON.parse(localStorage.getItem(LSP) || 'null'); if (p && !check(p).length && p.lang !== REF) packs[p.lang] = p; } catch {}
    const s = document.getElementById('langSel'), fi = document.getElementById('langFile');
    if (s) s.onchange = () => { if (s.value === '*') { s.value = st.lang; fi.value = ''; fi.click(); } else set(s.value); };
    if (fi) fi.onchange = () => { if (fi.files[0]) importFile(fi.files[0]); };
    let code = REF; try { code = localStorage.getItem(LS) || REF; } catch {}
    set(code, false);
  }
  return {init, set, check, packs, options, zones: {deep: SKIP_DEEP, self: SKIP_SELF}, get lang() { return st.lang; }, get missing() { return [...st.miss.entries()]; }, get count() { return st.n; },
    tr: s => st.T ? (st.T.tr(s) ?? s) : s, forget: () => { try { localStorage.removeItem(LSP); } catch {} for (const k in packs) if (!(k in NEXUS_LANGS)) delete packs[k]; set(REF); }};
})();
I18N.init();
