/* NEXUS 1.2 — traduction de l'interface : cœur sans DOM (aussi utilisé hors navigateur par la vérification).
   Les fichiers de langue associent une clé à un texte. Le texte français (langue de référence) sert à reconnaître
   ce que l'interface affiche ; la langue choisie fournit le texte de remplacement.
   1. correspondance exacte du texte entier (espaces normalisés) ;
   2. sinon, remplacement des fragments connus, du plus long au plus court (textes composés : « Run n° » + 12 + « terminé ») ;
      les données citées entre « » et les objets JSON ne sont remplacés que s'ils correspondent exactement à un texte connu ;
   3. un texte tronqué (« … ») est reconnu par son début. */
function nexusI18nCore(frStrings, tgtStrings, opts) {
  const o = opts || {};
  const ws = s => s.replace(/\s+/g, ' ').trim();
  const isL = c => c !== undefined && c !== '' && /\p{L}/u.test(c);
  // mots isolés qui existent aussi en anglais : remplacés seulement quand ils forment tout le texte
  const SOLO = new Set(o.solo || ['absent', 'court', 'flux', 'date', 'note', 'page', 'message', 'type', 'pass.', 'enc.', 'sens', 'contenu', 'Module']);
  const FRW = /(?<![\p{L}'’])(le|la|les|des|du|de|un|une|et|est|sur|avec|pour|dans|au|aux|ou|par|ce|cette|sans|puis|en|à|qui|que|ne|se|l|d|n|qu)(?=[^\p{L}]|$)/gu;
  const exact = new Map(), idx = new Map(), idxQ = new Map(), keysFr = [], pats = [];   // idxQ : fragments qui contiennent une citation complète « … »
  const put = (m, f, t) => { const k = f.slice(0, 2); if (!m.has(k)) m.set(k, []); m.get(k).push([f, t]); };
  for (const k in frStrings) {
    const t = tgtStrings[k]; if (t == null) continue;
    const f = ws(frStrings[k]); if (!f || !/\p{L}/u.test(f)) continue;
    exact.set(f, t); keysFr.push(f);
    if (f.includes('{}')) { const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); pats.push([new RegExp(f.split('{}').map(x => esc(x).replace(/«\s*$/, '«').replace(/^\s*»/, '»')).join('(\uE000\\d+\uE001)'), 'g'), t]); continue; }
    if (SOLO.has(f) || f.length < 2) continue;
    put(/«[^«»]*»/.test(f) ? idxQ : idx, f, t);
  }
  for (const m of [idx, idxQ]) for (const a of m.values()) a.sort((x, y) => y[0].length - x[0].length);
  let rem = '', cov = 0, lng = false;   // rem : texte non reconnu ; cov : lettres couvertes par des fragments connus (dernier appel de frag)
  function frag(s, m) {
    const at = i => {   // plus long fragment connu commençant en i (bornes de mots respectées)
      if (isL(s[i - 1]) && isL(s[i])) return null;
      const c = m.get(s.substr(i, 2)); if (!c) return null;
      for (const p of c) { const f = p[0]; if (s.startsWith(f, i) && !(isL(f[f.length - 1]) && isL(s[i + f.length])) && !(isL(f[0]) && isL(s[i - 1]))) return p; }
      return null;
    };
    let out = '', i = 0, hit = false; cov = 0; rem = ''; lng = false;
    while (i < s.length) {
      let p = at(i);
      if (p) {   // un fragment plus long qui commence juste après (ponctuation sautée) l'emporte
        for (let j = i + 1; j < i + p[0].length && !isL(s[j - 1]); j++) { const q = at(j); if (q && j + q[0].length > i + p[0].length) { out += s.slice(i, j); i = j; p = q; break; } }
        out += p[1]; i += p[0].length; hit = true; const nl = (p[0].match(/\p{L}/gu) || []).length; cov += nl; if (nl > 4 || /\s/.test(p[0])) lng = true; rem += ' '; continue;
      }
      out += s[i]; rem += s[i]; i++;
    }
    return hit ? out : null;
  }
  function trunc(w) {   // « La question saisie sous le… » → début d'un texte connu
    if (!w.endsWith('…') || w.length < 9) return null;
    const lead = (w.match(/^(?:[⚠✓✗◐•·]\s*|«\s*)/) || [''])[0], p = w.slice(lead.length, -1);
    if (p.length < 8) return null;
    const c = keysFr.filter(f => f.startsWith(p) && f.length > p.length); if (!c.length) return null;
    const t = exact.get(c[0]); return lead + t.slice(0, Math.max(p.length, 1)).trimEnd() + '…';
  }
  function plain(w) {   // texte sans JSON : les citations « … » sont masquées (traduites seulement si connues en entier)
    if (exact.has(w)) return {s: exact.get(w), hit: true};
    let hit = false; const store = [];
    const q0 = frag(w, idxQ); if (q0 != null) { w = q0; hit = true; }   // phrases connues qui contiennent leurs propres citations
    const masked = w.replace(/«([^«»]*)»/g, (m, q) => { const k = ws(q); let v = q; if (exact.has(k)) { hit = true; v = ' ' + exact.get(k) + ' '; } store.push(v); return '«\uE000' + (store.length - 1) + '\uE001»'; });
    let m2 = masked;
    for (const [re, t] of pats) m2 = m2.replace(re, (m, ph) => { hit = true; store.push(t.replace(/“?\{\}”?/, x => x.replace('{}', ph))); return '\uE000' + (store.length - 1) + '\uE001'; });
    const hit0 = hit; const f = frag(m2, idx); if (f != null) hit = true;
    // garde-fou : une phrase dont la plupart des mots sont inconnus est une donnée (texte importé, saisie) : on n'y touche pas
    const letters = (m2.replace(/\uE000\d+\uE001/g, '').match(/\p{L}/gu) || []).length;
    if (f != null && q0 == null && letters > 30 && cov / letters < 0.6 && (rem.match(FRW) || []).length >= 3) return {s: w, hit: false};
    // seuls de petits mots isolés reconnus (« en », « et »…) au milieu de mots inconnus : c'est une donnée (consigne saisie, texte du modèle)
    if (f != null && !lng && !hit0 && (rem.replace(/[\w-]+\.[\w.-]+/g, "").match(/\p{L}{3,}/gu) || []).length >= 2) return {s: w, hit: false};
    let out = f ?? m2; for (let k = 0; k < 3 && /\uE000/.test(out); k++) out = out.replace(/\uE000(\d+)\uE001/g, (m, n) => store[+n]);
    return {s: out, hit};
  }
  function inner(w) {
    if (exact.has(w)) return exact.get(w);
    const t = trunc(w); if (t != null) return t;
    const j = w.indexOf('{"');
    if (j >= 0) {   // données JSON (messages envoyés au modèle, résultats d'outils) : jamais traduites
      const e = w.lastIndexOf('}'), b = e > j ? e + 1 : w.length;
      const A = plain(w.slice(0, j)), B = b < w.length ? plain(w.slice(b)) : {s: '', hit: false};
      return A.hit || B.hit ? A.s + w.slice(j, b) + B.s : null;
    }
    const r = plain(w); return r.hit ? r.s : null;
  }
  const polish = o.polish || (s => s);
  const cache = new Map();
  // Renvoie le texte traduit, ou null si rien n'est reconnu (le texte reste tel quel).
  function tr(s) {
    if (!s || !/\p{L}/u.test(s)) return null;   // nombres seuls : inchangés
    if (cache.has(s)) return cache.get(s);
    const lead = s.match(/^\s*/)[0], rest = s.slice(lead.length), trail = rest.match(/\s*$/)[0];
    const w = ws(rest); let r = inner(w);
    if (r != null) r = lead + polish(r) + trail; else { const p = polish(w); if (p !== w) r = lead + p + trail; }
    if (cache.size > 20000) cache.clear(); cache.set(s, r); return r;
  }
  return {tr, exact, size: exact.size};
}
if (typeof module !== 'undefined') module.exports = nexusI18nCore;
