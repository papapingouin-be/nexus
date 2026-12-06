"""nexus-v1.0.html = nexus-v0.90.html + panneau « À propos » (guide des scénarios, données et mémoire, traçabilité
des versions et de l'environnement, limites connues). Aucun changement des moteurs.
Usage : build100.py nexus-v0.90.html nexus-v1.0.html"""
import sys, os
SRC, OUT = sys.argv[1], sys.argv[2]
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:120]); s = s.replace(old, new)
for a, b in [('<title>NEXUS · 0.90</title>', '<title>NEXUS · 1.0</title>'), ('/* NEXUS 0.90 — feuille de style unique', '/* NEXUS 1.0 — feuille de style unique'),
             ('letter-spacing:1px;color:var(--dim)">0.90</small>', 'letter-spacing:1px;color:var(--dim)">1.0</small>'), ('<span>LOCAL · NEXUS 0.90</span>', '<span>LOCAL · NEXUS 1.0</span>'),
             ('   NEXUS 0.90 — laboratoire pédagogique local', '   NEXUS 1.0 — laboratoire pédagogique local'), ("const VERSION = '0.90';", "const VERSION = '1.0';")]: rep(a, b)
rep('<button id="btnSettings" title="Paramètres de génération">⚙</button>', '<button id="btnSettings" title="Paramètres de génération">⚙</button>\n <button id="btnAbout" title="Guide, données et mémoire, traçabilité, limites connues">ⓘ</button>')
rep('\n@media (max-width:999px){\n', '\n' + open(os.path.join(D, 'v100.css'), encoding='utf-8').read() + '@media (max-width:999px){\n')
rep("function popup(title, html) { $('modalBody').innerHTML =", "function popup(title, html) { $('modalBody').className = ''; $('modalBody').innerHTML =")
js = open(os.path.join(D, 'v100.js'), encoding='utf-8').read()
rep("""/* =====================================================================
   LIAISONS
   ===================================================================== */""", js + """
/* =====================================================================
   LIAISONS
   ===================================================================== */
$('btnAbout').onclick = () => openAbout();""")
open(OUT, 'w', encoding='utf-8').write(s); print('ok', len(s))
