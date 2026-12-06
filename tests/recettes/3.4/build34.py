import json, re, sys, hashlib
SRC, OUT, I18N_IN, I18N_OUT = sys.argv[1:5]
h = open(SRC, encoding='utf-8').read()

def rep(old, new, n=1):
    global h
    c = h.count(old)
    assert c == n, (c, old[:80])
    h = h.replace(old, new)

# 1) CSS V3.4 (à la fin de la feuille principale)
CSS = r'''
/* ===== V3.4 ===== */
/* Préférences plus étroites : une colonne, réglages groupés dans le même cadre */
@media (min-width:641px){
#topInf{grid-template-columns:150px minmax(0,1fr)}
#prefsBox .prefgrid{grid-template-columns:minmax(0,1fr);gap:3px}
#prefsBox .prefgrid>span{text-align:center}
#prefsBox .prefgrid button,#prefsBox .prefgrid select{min-height:27px;font-size:11px;padding:2px 4px}
/* La colonne « lecture / session prête » est remplacée par l'overlay des échanges */
#topInf .topr{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
}
/* Barre d'actions : au bureau, posée sous la colonne principale (hors de la zone qui défile) : toujours visible, ne recouvre rien.
   Au téléphone (≤ 640 px), elle reste à la fin de la colonne, dans le flux (aucun recouvrement). */
body>.bar.infbar{flex:none;margin:0;padding:6px 10px;border-top:1px solid #23617b;background:#050e18f2;position:relative;z-index:8}
#viewInfer[hidden]+.bar.infbar{display:none}
/* Overlay dynamique des échanges en cours */
.xchg{position:fixed;right:16px;bottom:72px;z-index:30;width:min(340px,calc(100vw - 32px));max-height:40vh;overflow:hidden;pointer-events:none;
 background:#06121cee;border:1px solid #9e7340;border-radius:6px;box-shadow:0 6px 18px #000b;padding:6px 8px;font:10.5px var(--mono);color:#cfe5ee;
 transition:opacity .25s}
.xchg[hidden]{display:block!important;opacity:0;visibility:hidden}
.xchg .xh{display:flex;justify-content:space-between;gap:8px;align-items:baseline;color:#ffd08a}
.xchg .xh b{font-size:10px;letter-spacing:.5px}.xchg .xh small{color:#d0aa72;font-size:10px}
.xchg .wire{margin:4px 0 5px;background:#9e7340}.xchg .wire:after{border-left-color:var(--amber)}
.xchg ol{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}
.xchg li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#bfe3f0}
.xchg li:first-child{color:#fff}
.xchg li code{color:#ffd08a;font:inherit}
.xchg li.lg{color:var(--dim)}
@media (max-width:640px){
 .bar>#hint.one{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .xchg{left:8px;right:8px;width:auto;font-size:12px;max-height:30vh}
}
'''
i = h.index('</style>'); h = h[:i] + CSS + h[i:]

# 2) HTML : retrait de la colonne « lecture » ; overlay ajouté avant la barre d'Inférence
rep('''  <div class="transfer"><span>lecture</span><i class="wire" id="wireLoad"></i><small id="transferStatus">hors session</small></div>
  <section class="box" id="ragSk">''', '''  <section class="box" id="ragSk">''')
rep(''' <div class="bar">
  <button id="stop" disabled>■ Arrêter</button>''', ''' <div class="xchg" id="xchg" hidden aria-live="off"><div class="xh"><b>ÉCHANGES EN COURS</b><small id="transferStatus">hors session</small></div><i class="wire" id="wireLoad"></i><ol id="xchgList"></ol></div>
 <div class="bar">
  <button id="stop" disabled>■ Arrêter</button>''')

# 3) JS : overlay (défini juste après le journal)
rep('''function log(text) {
  logLines.unshift(new Date().toLocaleTimeString('fr-BE') + ' · ' + text);
  if (logLines.length > 300) logLines.length = 300;
}''', '''function log(text) {
  logLines.unshift(new Date().toLocaleTimeString('fr-BE') + ' · ' + text);
  if (logLines.length > 300) logLines.length = 300;
  xchPush(text);
}
/* V3.4 : overlay des échanges en cours (remplace la colonne « lecture / session prête »).
   Chaque ligne est un événement réel : un transfert animé (même source que les paquets) ou une ligne du journal.
   Visible pendant le chargement et la génération, puis 4 s après le dernier échange. Aucun calcul, aucune mesure. */
var XCH = {items: [], t: 0, raf: 0, timer: 0};
var XCH_NAMES = {prompt: 'txt in', tokBar: 'TOKENIZER', cellCtx: 'contexte', stIn: 'entrée', cellW: 'poids', stEmb: 'embedding',
  att: 'attention', cellKV: 'cache K/V', mlp: 'MLP', stHead: 'tête', stSel: 'sélection', stOut: 'ID choisi', decBar: 'décodeur',
  output: 'txt out', stBlk: 'couches', storage: 'stockage', ramBox: 'RAM', ragBar: 'RAG', toolLine: 'outils'};
function xchPush(text, from, to) {
  XCH.items.unshift({text: String(text ?? ''), from, to}); if (XCH.items.length > 6) XCH.items.length = 6;
  XCH.t = performance.now(); clearTimeout(XCH.timer); XCH.timer = setTimeout(xchRender, 4100);
  if (!XCH.raf) XCH.raf = requestAnimationFrame(xchRender);
}
function xchRender() {
  XCH.raf = 0; const box = document.getElementById('xchg'); if (!box) return;
  let busy = false; try { busy = isBusy(); } catch {}
  const live = XCH.items.length && (busy || performance.now() - XCH.t < 4000);
  if (!live) { box.hidden = true; if (busy) { clearTimeout(XCH.timer); XCH.timer = setTimeout(xchRender, 1000); } return; }
  const bar = document.getElementById('stop')?.parentNode, r = bar && bar.getBoundingClientRect();
  if (r && r.height) box.style.bottom = Math.max(8, innerHeight - Math.min(r.top, innerHeight) + 8) + 'px';
  const nm = id => XCH_NAMES[id] ? '<span>' + XCH_NAMES[id] + '</span>' : '';
  document.getElementById('xchgList').innerHTML = XCH.items.map(x => x.from
    ? '<li><code>' + esc(x.text) + '</code> · ' + nm(x.from) + (XCH_NAMES[x.to] ? ' → ' + nm(x.to) : '') + '</li>'
    : '<li class="lg">' + esc(x.text) + '</li>').join('');
  box.hidden = false;
  if (busy) { clearTimeout(XCH.timer); XCH.timer = setTimeout(xchRender, 1000); }
}''')
rep('''function fly(text, fromId, toId, kind = 'data', dur = 650) {
  if (!gen.anim) return;''', '''function fly(text, fromId, toId, kind = 'data', dur = 650) {
  if (S.view === 'infer') xchPush(text, fromId, toId);   // V3.4 : overlay des échanges (même avec l'animation coupée)
  if (!gen.anim) return;''')

# 3b) Générer : posé dans le coin bas-droit de la zone de saisie, jamais sur la ligne des paramètres
rep('''function pulse(id) {''', '''/* V3.4 : « Générer » reste dans la zone de saisie (au téléphone, la ligne des paramètres passe sur deux lignes). */
(() => { const box = document.getElementById('inBox'), ta = document.getElementById('prompt'), run = document.getElementById('run');
  if (!box || !ta || !run || typeof ResizeObserver === 'undefined') return;
  const place = () => { const b = box.getBoundingClientRect(), t = ta.getBoundingClientRect(); if (!b.height || !t.height) return;
    run.style.bottom = Math.max(4, Math.round(b.bottom - t.bottom + 6)) + 'px'; };
  new ResizeObserver(place).observe(box); new ResizeObserver(place).observe(ta); addEventListener('resize', place); place(); })();
function pulse(id) {''')

# 3c) déplacement de la barre au bureau (après l'initialisation téléphone, qui équipe main>.bar du bouton ⋯)
rep('''/* ===================== NEXUS 1.2 : langue de l'interface ===================== */''', '''/* V3.4 : barre d'actions d'Inférence en bas de la colonne principale.
   Bureau (> 640 px) : la barre sort de la zone qui défile et se place juste sous elle, au-dessus du pied de page.
   Téléphone : elle revient à la fin de la colonne, dans le flux. Mêmes boutons, mêmes identifiants. */
(() => { const v = document.getElementById('viewInfer'), bar = v && v.querySelector(':scope>.bar'); if (!bar) return;
  const mq = matchMedia('(max-width:640px)');
  const put = () => { if (mq.matches) { if (bar.parentNode !== v) { v.appendChild(bar); bar.classList.remove('infbar'); } }
    else if (bar.previousElementSibling !== v) { v.after(bar); bar.classList.add('infbar'); } };
  put(); if (mq.addEventListener) mq.addEventListener('change', put); })();
/* ===================== NEXUS 1.2 : langue de l'interface ===================== */''')

# 4) RAG : désactivé à chaque ouverture ; un RAG incomplet n'empêche plus la génération
rep('''try { Object.assign(rag, JSON.parse(localStorage.getItem('nexus.rag') || '{}')); } catch {}''',
    '''try { Object.assign(rag, JSON.parse(localStorage.getItem('nexus.rag') || '{}')); } catch {}
rag.on = false;   // V3.4 : le RAG est désactivé à chaque ouverture (les autres réglages RAG restent mémorisés)''')
rep('''  const useRag = opt.messages ? false : (opt.rag ?? rag.on);''', '''  let useRag = opt.messages ? false : (opt.rag ?? rag.on), ragSkip = null;''')
rep('''  if (useRag && !opt.ragFound) { const why = ragBlocker(); if (why) { hint('RAG impossible : ' + why + '. Désactiver le RAG ou compléter la chaîne.', 'err'); return false; } }''',
    '''  if (useRag && !opt.ragFound) { const why = ragBlocker(); if (why) {
    if (opt.rag) { hint('RAG impossible : ' + why + '. Désactiver le RAG ou compléter la chaîne.', 'err'); return false; }
    /* V3.4 : RAG activé mais chaîne incomplète : on génère sans documents, avec un avertissement d'une ligne. */
    useRag = false; ragSkip = why; log('RAG ignoré : ' + why);
  } }''')
rep('''  setPhase('running', 'TOKENISATION'); hint(R.rag ? 'RAG : composition du prompt (budget compté par le tokenizer du LLM), puis tokenisation…' : 'Gabarit de conversation appliqué, tokenisation en cours…');''',
    '''  setPhase('running', 'TOKENISATION'); if (ragSkip) hint('RAG ignoré : ' + ragSkip + '. Génération sans documents.', 'warn one'); else hint(R.rag ? 'RAG : composition du prompt (budget compté par le tokenizer du LLM), puis tokenisation…' : 'Gabarit de conversation appliqué, tokenisation en cours…');''')

# 5) Langues : clés ajoutées
NEW = {
 'ui.echanges_en_cours': ('ÉCHANGES EN COURS', 'LIVE EXCHANGES'),
 'ui.contexte_v34': ('contexte', 'context'),
 'ui.cache_k_v_v34': ('cache K/V', 'K/V cache'),
 'ui.selection_v34': ('sélection', 'selection'),
 'ui.decodeur_v34': ('décodeur', 'decoder'),
 'ui.couches_v34': ('couches', 'layers'),
 'ui.outils_v34': ('outils', 'tools'),
 'ui.rag_ignore': ('RAG ignoré', 'RAG skipped'),
 'ui.generation_sans_documents_v34': ('Génération sans documents.', 'Generating without documents.'),
}
line = [l for l in h.split('\n') if l.startswith('const NEXUS_LANGS = ')][0]
m = re.match(r'const NEXUS_LANGS = (.*), NEXUS_LANG_ADDED = (.*);$', line)
L = json.loads(m.group(1)); A = json.loads(m.group(2))
frv = set(L['fr']['strings'].values())
added = []
for k, (fr, en) in NEW.items():
    if fr in frv: print('déjà connu :', fr); continue
    assert k not in L['fr']['strings']
    L['fr']['strings'][k] = fr; L['en-GB']['strings'][k] = en; added.append(k)
A['3.4'] = added
newline = 'const NEXUS_LANGS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ', NEXUS_LANG_ADDED = ' + json.dumps(A, ensure_ascii=False, separators=(',', ':')) + ';'
assert h.count(line) == 1
h = h.replace(line, newline)
import os
os.makedirs(I18N_OUT, exist_ok=True)
for lg in ['fr', 'en-GB']:
    src = json.load(open(os.path.join(I18N_IN, lg + '.json'), encoding='utf-8'))
    assert {k: v for k, v in src['strings'].items()} == {k: v for k, v in L[lg]['strings'].items() if k not in added}
    src['strings'] = L[lg]['strings']
    json.dump(src, open(os.path.join(I18N_OUT, lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest()[:16], 'clés', added)
