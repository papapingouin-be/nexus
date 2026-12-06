// Préchargement (-r) : ajoute à chaque page un collecteur de textes affichés (texte + attributs), écrit dans $HARVEST (une ligne JSON par texte nouveau).
const fs = require('fs');
const OUT = process.env.HARVEST; if (OUT) {
const pw = require('playwright'); const seen = new Set();
const SCRIPT = `(() => { const sent = new Set(); const ATTR = ['title','placeholder','aria-label','data-end'];
  const path = el => { const p = []; for (let e = el; e && e !== document.body && p.length < 6; e = e.parentElement) p.push(e.id ? '#' + e.id : (e.tagName||'').toLowerCase() + (e.classList && e.classList[0] ? '.' + e.classList[0] : '')); return p.reverse().join('>'); };
  const send = (t, el, a) => { t = (t || '').replace(/\\s+/g, ' ').trim(); if (!t || !/\\p{L}/u.test(t)) return; const k = (a||'') + '|' + t; if (sent.has(k)) return; sent.add(k); console.debug('§H' + JSON.stringify({ t, a: a || '', z: path(el) })); };
  const walk = n => { if (n.nodeType === 3) { const p = n.parentElement; if (p && !/^(SCRIPT|STYLE)$/.test(p.tagName)) send(n.data, p); return; } if (n.nodeType !== 1) return; for (const a of ATTR) if (n.hasAttribute(a)) send(n.getAttribute(a), n, a); for (const c of n.childNodes) walk(c); };
  const start = () => { walk(document.body); new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') walk(m.target); else if (m.type === 'attributes') { if (m.target.hasAttribute(m.attributeName)) send(m.target.getAttribute(m.attributeName), m.target, m.attributeName); } else m.addedNodes.forEach(walk); } }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR }); };
  if (document.body) start(); else addEventListener('DOMContentLoaded', start); })();`;
const hookCtx = ctx => { ctx.addInitScript(SCRIPT); const hp = p => p.on('console', m => { if (m.type() !== 'debug') return; const x = m.text(); if (!x.startsWith('§H')) return; if (seen.has(x)) return; seen.add(x); fs.appendFileSync(OUT, x.slice(2) + '\n'); }); ctx.pages().forEach(hp); ctx.on('page', hp); };
const L = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => { const b = await L(...a); const NC = b.newContext.bind(b); b.newContext = async (...o) => { const c = await NC(...o); hookCtx(c); return c; }; const NP = b.newPage.bind(b); b.newPage = async (...o) => { const p = await NP(...o); hookCtx(p.context()); return p; }; return b; };
}
