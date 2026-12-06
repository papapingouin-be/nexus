"""nexus-v1.2.html = nexus-v1.1.html + interface multilingue (français de référence, anglais britannique), sélecteur de langue,
import d'un fichier de langue. Le code de NEXUS reste écrit en français : la traduction se fait à l'affichage (src/i18n-*.js).
Moteurs, calculs, données envoyées aux modèles et fichiers exportés : inchangés.
Usage : build120.py nexus-v1.1.html DOSSIER_LANGUES nexus-v1.2.html [SHA256_DE_LA_1.1] [OCTETS_DE_LA_1.1]"""
import sys, os, json
SRC, LANGS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
SHA11 = sys.argv[4] if len(sys.argv) > 4 else '0e4964d9c96a7df3001ae30f4cbd43ede57ded734f608af80722b70a21eae05a'
SIZE11 = sys.argv[5] if len(sys.argv) > 5 else '455 789'
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
src = lambda n: open(os.path.join(D, n), encoding='utf-8').read()
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:140]); s = s.replace(old, new)

# ---------- version ----------
for a, b in [('<title>NEXUS · 1.1</title>', '<title>NEXUS · 1.2</title>'), ('/* NEXUS 1.1 — feuille de style unique', '/* NEXUS 1.2 — feuille de style unique'),
             ('letter-spacing:1px;color:var(--dim)">1.1</small>', 'letter-spacing:1px;color:var(--dim)">1.2</small>'), ('<span>LOCAL · NEXUS 1.1</span>', '<span>LOCAL · NEXUS 1.2</span>'),
             ('   NEXUS 1.1 — laboratoire pédagogique local', '   NEXUS 1.2 — laboratoire pédagogique local'), ("const VERSION = '1.1';", "const VERSION = '1.2';")]: rep(a, b)

# ---------- sélecteur de langue (en-tête) ----------
rep('<span>LOCAL · NEXUS 1.2</span>',
    '<span>LOCAL · NEXUS 1.2</span><select id="langSel" aria-label="Langue de l\'interface"><option value="fr">FR · Français</option></select><input hidden id="langFile" type="file" accept=".json,application/json">')
rep("'<p class=\"muted\">Appliqués à la prochaine génération.", "'<label>Langue / Language<select id=\"gLang\" data-i18n-off=\"\">' + I18N.options() + '</select><small>s\\'applique tout de suite · aussi en bas à gauche de l\\'écran (🌐) · ⇡ … pour importer un fichier de langue</small></label>' +\n    '<p class=\"muted\">Appliqués à la prochaine génération.")
rep("  const clamp = (v, a, b, d) => { v = Number(v); return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };\n  $('gSave').onclick", "  $('gLang').onchange = () => I18N.set($('gLang').value);\n  const clamp = (v, a, b, d) => { v = Number(v); return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };\n  $('gSave').onclick")
rep('#devSel{', '#langSel{flex:none;height:17px;background:#071725;border:1px solid #28617a;border-radius:3px;padding:0 2px;font:10px var(--mono);color:#e8f6ff;border-color:#3fb6d8;cursor:pointer}\n#devSel{')

# ---------- journaux affichés dans <pre> : traduits ligne à ligne ----------
rep("'<h4>Journal</h4><pre>'", "'<h4>Journal</h4><pre data-i18n>'")
rep("'<h4>Journal de l\\'index</h4><pre>'", "'<h4>Journal de l\\'index</h4><pre data-i18n>'")

# ---------- noms et descriptions écrits par l'utilisateur (circuits, exercices personnels) : jamais traduits ----------
rep("""'" title="' + esc(x.description || '') + '"><td>' + esc(x.name) + (BUILTIN_CIRCUITS.includes(x) ? '' : ' <span class="muted">(perso)</span>')""",
    """'"' + (BUILTIN_CIRCUITS.includes(x) ? '' : ' data-i18n-off="title"') + ' title="' + esc(x.description || '') + '"><td>' + (BUILTIN_CIRCUITS.includes(x) ? esc(x.name) : '<span data-i18n-off="">' + esc(x.name) + '</span>') + (BUILTIN_CIRCUITS.includes(x) ? '' : ' <span class="muted">(perso)</span>')""")
rep("""'</span><span>' + esc(e.title) + '</span><small>'""", """'</span><span' + (BUILTIN_EX.includes(e) ? '' : ' data-i18n-off=""') + '>' + esc(e.title) + '</span><small>'""")
rep("""$('exBody').innerHTML = '<h3 class="exTitle">' + esc(ex.title) + '</h3>' +""", """$('exBody').innerHTML = '<h3 class="exTitle"' + (BUILTIN_EX.includes(ex) ? '' : ' data-i18n-off=""') + '>' + esc(ex.title) + '</h3>' +""")

# ---------- traçabilité, données, limites ----------
rep("  ['1.0', '376 703', '4609448a9d72e1d480b6818880dd7f324bdc0b3cc3b7378249115ec75db31ad8', 'recette globale, guide, données, traçabilité'],\n];",
    "  ['1.0', '376 703', '4609448a9d72e1d480b6818880dd7f324bdc0b3cc3b7378249115ec75db31ad8', 'recette globale, guide, données, traçabilité'],\n  ['1.1', '" + SIZE11 + "', '" + SHA11 + "', 'exercices, calcul GPU (WebGPU), banc CPU/GPU'],\n];")
rep("  ['nexus.exercise', 'Exercice sélectionné', () => { EXS.sel = BUILTIN_EX[0].id; }],\n];",
    "  ['nexus.exercise', 'Exercice sélectionné', () => { EXS.sel = BUILTIN_EX[0].id; }],\n  ['nexus.lang', 'Langue de l\\'interface', () => { if (typeof I18N !== 'undefined') I18N.set('fr', false); }],\n  ['nexus.langpack', 'Fichier de langue importé', () => { if (typeof I18N !== 'undefined') I18N.forget(); }],\n];")
rep("  ['Recette', 'La recette automatique utilise des packs de test",
    "  ['Langues', 'Interface en français (référence) et en anglais britannique ; d\\'autres langues par fichier nexus-lang. Ne sont jamais traduits : textes produits ou reçus par les modèles (consignes comprises, en anglais), saisies, documents, tokens, fichiers exportés (JSON) et valeurs mesurées (virgule décimale comprise). Les noms donnés par l\\'utilisateur restent tels quels.'],\n  ['Recette', 'La recette automatique utilise des packs de test")

# ---------- module de langue (à la fin du script, après le premier rendu) ----------
fr = json.load(open(os.path.join(LANGS, 'fr.json'), encoding='utf-8')); en = json.load(open(os.path.join(LANGS, 'en-GB.json'), encoding='utf-8'))
assert set(fr['strings']) == set(en['strings']), 'clés différentes entre fr et en-GB'
packs = json.dumps({'fr': fr, 'en-GB': en}, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
mod = ('\n/* ===================== NEXUS 1.2 : langue de l\'interface ===================== */\n'
       'const NEXUS_LANGS = ' + packs + ';\n' + src('i18n-polish.js') + src('i18n-core.js') + src('i18n-dom.js'))
mod = mod.replace("if (typeof module !== 'undefined') module.exports = NEXUS_POLISH;\n", '').replace("if (typeof module !== 'undefined') module.exports = nexusI18nCore;\n", '')
rep("log('NEXUS ' + VERSION + ' · moteur local · page ' + location.protocol);", "log('NEXUS ' + VERSION + ' · moteur local · page ' + location.protocol);" + mod)
open(OUT, 'w', encoding='utf-8').write(s)
print('écrit', OUT, len(s.encode('utf-8')), 'octets')
