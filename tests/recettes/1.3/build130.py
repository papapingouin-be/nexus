"""nexus-v1.3.html = nexus-v1.2.html + mise en page pour écran de téléphone (640 px et moins) : menu ☰ repliable,
vues en bandeau d'onglets, cadres empilés et repliables, barre d'actions collée en bas (principales + ⋯),
boutons de 44 px au moins, textes agrandis, fenêtres plein écran, puce CPU/GPU dans l'en-tête.
Au-dessus de 640 px, l'affichage est celui de la 1.2. Moteurs, calculs, mesures et exports : inchangés.
Usage : build130.py nexus-v1.2.html DOSSIER_LANGUES_1.3 nexus-v1.3.html [SHA256_DE_LA_1.2] [OCTETS_DE_LA_1.2]"""
import sys, os, json
SRC, LANGS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
SHA12 = sys.argv[4] if len(sys.argv) > 4 else 'da34a6fab3e2dade0b1e3d16f90a576e3ea3d7372d2ef1be60c3bf37a75ac1e0'
SIZE12 = sys.argv[5] if len(sys.argv) > 5 else '768 534'
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
src = lambda n: open(os.path.join(D, n), encoding='utf-8').read()
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:140]); s = s.replace(old, new)

# ---------- version ----------
for a, b in [('<title>NEXUS · 1.2</title>', '<title>NEXUS · 1.3</title>'), ('/* NEXUS 1.2 — feuille de style unique', '/* NEXUS 1.3 — feuille de style unique'),
             ('letter-spacing:1px;color:var(--dim)">1.2</small>', 'letter-spacing:1px;color:var(--dim)">1.3</small>'), ('<span>LOCAL · NEXUS 1.2</span>', '<span>LOCAL · NEXUS 1.3</span>'),
             ('   NEXUS 1.2 — laboratoire pédagogique local', '   NEXUS 1.3 — laboratoire pédagogique local'), ("const VERSION = '1.2';", "const VERSION = '1.3';")]: rep(a, b)

# ---------- correctifs d'affichage GPU/CPU faits dans nexus-v1.1.html le 5 décembre (repris à l'identique) ----------
rep("@media (max-width:999px){#viewEx{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(120px,.6fr) minmax(0,1.4fr) auto}#exCat{grid-column:1/-1}}\n",
    "@media (max-width:999px){#viewEx{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(120px,.6fr) minmax(0,1.4fr) auto}#exCat{grid-column:1/-1}}\n"
    "/* 1.1 — backend visible : GPU = magenta, CPU = cyan (contraste ≥ 4,5 sur le fond sombre) */\n"
    "#cpuBox.gpu{border-color:#c24fa8;background:linear-gradient(145deg,#2a0f24ee,#07121e)}\n"
    "#cpuBox.gpu>.ttl{color:#ff9be6}\n"
    "#engineBadge.gpu{border-color:#ff6fd8;color:#ffd6f3;background:#2a0f24}\n")
rep("  $('btnSettings').disabled = isBusy(); $('btnArch').disabled = !S.loaded;\n}",
    "  $('btnSettings').disabled = isBusy(); $('btnArch').disabled = !S.loaded;\n"
    "  const eb = $('engineBadge'); if (eb) { const g = S.loaded && S.device?.used === 'webgpu'; eb.textContent = g ? '◆ GPU · WebGPU' : S.loaded ? '▦ CPU · WASM' : 'MOTEUR RÉEL · local'; eb.classList.toggle('gpu', !!g); eb.title = g ? 'Calcul du LLM sur GPU (WebGPU)' : 'Moteur d\\'exécution : CPU (WASM) ou GPU (WebGPU) au chargement'; }\n}")
rep("  $('cpuTtl').textContent = S.device?.used === 'webgpu' ? '▦ GPU · ONNX Runtime WebGPU' : '▦ CPU · ONNX Runtime WASM · 1 thread';\n",
    "  const gpuOn = S.device?.used === 'webgpu';\n"
    "  $('cpuTtl').textContent = gpuOn ? '◆ GPU · ONNX Runtime WebGPU' : S.device?.fallback ? '▦ CPU · GPU demandé, repli (voir ⌁ Mesures)' : '▦ CPU · ONNX Runtime WASM · 1 thread';\n"
    "  $('cpuBox').classList.toggle('gpu', gpuOn);\n")
# la 1.1 a été révisée sur place (correctifs ci-dessus) : l'historique cite le fichier tel qu'il est maintenant dans le dossier
rep("  ['1.1', '455 789', '0e4964d9c96a7df3001ae30f4cbd43ede57ded734f608af80722b70a21eae05a',", "  ['1.1', '456 564', '90660dbbdcf153f6cabb9d302e5432d40df618504e3a0edc6a182e90fa513c0a',")

# ---------- styles du téléphone (avant la règle « mouvement réduit », qui reste la dernière) ----------
rep('@media (prefers-reduced-motion:reduce)', src('mobile.css').replace('/*FONTS*/\n', src('fonts.css')) + '@media (prefers-reduced-motion:reduce)')

# ---------- puce CPU/GPU tenue à jour avec le sélecteur de backend ----------
rep("  const b = $('btnBench'); if (b) b.disabled = isBusy() || GB.running || EXS.running;\n}",
    "  const b = $('btnBench'); if (b) b.disabled = isBusy() || GB.running || EXS.running;\n  if (typeof mobDev === 'function') mobDev();\n}")

# ---------- largeur naturelle du synoptique (utilisée seulement par la mise en page du téléphone) ----------
rep("svg.setAttribute('viewBox', '0 0 600 60'); CIR.layout = null; return; }", "svg.setAttribute('viewBox', '0 0 600 60'); svg.style.setProperty('--cw', '600px'); CIR.layout = null; return; }")
rep("  svg.setAttribute('viewBox', '0 0 ' + lay.W + ' ' + lay.H);\n", "  svg.setAttribute('viewBox', '0 0 ' + lay.W + ' ' + lay.H); svg.style.setProperty('--cw', lay.W + 'px');\n")

# ---------- téléphone : la barre d'adresse qui se replie au défilement change la hauteur de la fenêtre ; seule une
# vraie largeur nouvelle annule l'animation en cours (comme avant sur ordinateur) ----------
rep("window.addEventListener('resize', cancelFlow);", "let lastW = innerWidth; window.addEventListener('resize', () => { if (typeof isMobile === 'function' && isMobile() && innerWidth === lastW) return; lastW = innerWidth; cancelFlow(); });")

# ---------- traçabilité, limites ----------
rep("  ['1.1', '456 564', '90660dbbdcf153f6cabb9d302e5432d40df618504e3a0edc6a182e90fa513c0a', 'exercices, calcul GPU (WebGPU), banc CPU/GPU'],\n];",
    "  ['1.1', '456 564', '90660dbbdcf153f6cabb9d302e5432d40df618504e3a0edc6a182e90fa513c0a', 'exercices, calcul GPU (WebGPU), banc CPU/GPU'],\n  ['1.2', '" + SIZE12 + "', '" + SHA12 + "', 'interface multilingue (français, anglais britannique)'],\n];")
rep("  ['Recette', 'La recette automatique utilise des packs de test",
    "  ['Téléphone', 'Mise en page pour écran étroit (640 px et moins) : cadres empilés et repliables, menu ☰, barre d\\'actions en bas. Vérifiée dans Chrome en émulation de téléphone (360 à 430 px), pas sur un vrai téléphone. Faire tourner un LLM dans un téléphone reste lourd (mémoire, batterie, chaleur).'],\n  ['Recette', 'La recette automatique utilise des packs de test")

# ---------- module téléphone (avant la couche de langue, pour que ses textes soient traduits au démarrage) ----------
anchor = "log('NEXUS ' + VERSION + ' · moteur local · page ' + location.protocol);"
assert s.count(anchor) == 1
i = s.index(anchor) + len(anchor); j = s.index('\n/* ===================== NEXUS 1.2 : langue de l\'interface', i)
assert j == i, 'module de langue attendu juste après le journal de démarrage'
s = s[:i] + src('mobile.js') + s[i:]

# ---------- fichiers de langue 1.3 (mêmes clés que la 1.2 + celles de la 1.3) ----------
fr = json.load(open(os.path.join(LANGS, 'fr.json'), encoding='utf-8')); en = json.load(open(os.path.join(LANGS, 'en-GB.json'), encoding='utf-8'))
assert set(fr['strings']) == set(en['strings']), 'clés différentes entre fr et en-GB'
added = json.load(open(os.path.join(LANGS, 'ajouts-1.3.json'), encoding='utf-8'))
assert all(k in fr['strings'] for k in added), 'clé 1.3 absente des fichiers de langue'
packs = json.dumps({'fr': fr, 'en-GB': en}, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
i = s.index('const NEXUS_LANGS = '); j = s.index(';\n', i)
s = s[:i] + 'const NEXUS_LANGS = ' + packs + ', NEXUS_LANG_ADDED = ' + json.dumps({'1.3': added}) + s[j:]
# un fichier de langue fait pour une version précédente reste accepté : seules les clés ajoutées depuis peuvent y manquer (affichées en français)
rep("const ref = packs[REF].strings, miss = Object.keys(ref).filter(k => typeof p.strings[k] !== 'string' || !p.strings[k].trim());",
    "const ref = packs[REF].strings, later = new Set(Object.entries(NEXUS_LANG_ADDED).filter(([v]) => String(p.nexus || '').localeCompare(v, undefined, {numeric: true}) < 0).flatMap(([, ks]) => ks)), miss = Object.keys(ref).filter(k => (typeof p.strings[k] !== 'string' || !p.strings[k].trim()) && !(later.has(k) && !(k in p.strings)));")

# --- 1.3 : correctifs GPU (fil Android) ----------------------------------------------------------------
# 1) le worker essaie plusieurs options de requestAdapter et rapporte la réponse exacte de chaque essai
OLD_A = """            const a = await Promise.race([navigator.gpu.requestAdapter(), new Promise(r => setTimeout(() => r('délai'), 4000))]);
            if (a === 'délai') throw Error('requestAdapter sans réponse en 4 s');
            if (!a) throw Error('aucun adaptateur WebGPU (pilote, liste de blocage ou option du navigateur)');
"""
NEW_A = """            /* 1.1.1 : requestAdapter peut renvoyer null sans options alors que la page voit WebGPU (cas Android observé) :
               on essaie plusieurs options et on rapporte la réponse exacte de chaque essai. */
            const tries = [undefined, {powerPreference: 'high-performance'}, {powerPreference: 'low-power'}];
            let a = null; const why = [];
            for (const o of tries) {
              const r = await Promise.race([navigator.gpu.requestAdapter(o).catch(e => 'exception : ' + ((e && e.message) || e)), new Promise(res => setTimeout(() => res('délai'), 4000))]);
              if (r && typeof r === 'object') { a = r; break; }
              why.push((o ? JSON.stringify(o) : 'sans option') + ' → ' + (r === 'délai' ? 'pas de réponse en 4 s' : typeof r === 'string' ? r : 'null'));
            }
            if (!a) throw Error('requestAdapter (worker) : ' + why.join(' ; '));
"""
assert s.count(OLD_A)==1, s.count(OLD_A)
s = s.replace(OLD_A, NEW_A)
# 2) le chargement lit le sélecteur affiché, et non seulement la variable devPref
OLD_B = """    S.reqDevice = devPref;
    worker.postMessage({type: 'load', device: devPref,"""
NEW_B = """    S.reqDevice = devSelDevice();
    worker.postMessage({type: 'load', device: S.reqDevice,"""
assert s.count(OLD_B)==1, s.count(OLD_B)
s = s.replace(OLD_B, NEW_B)
# 3) fonction qui lit le sélecteur (définie avant devName)
OLD_C = "const devName = d =>"
assert s.count(OLD_C)==1, s.count(OLD_C)
s = s.replace(OLD_C, "const devSelDevice = () => { const v = document.getElementById('devSel')?.value; return v === 'webgpu' || v === 'wasm' ? v : devPref; };\n" + OLD_C, 1)

open(OUT, 'w', encoding='utf-8').write(s)
print('écrit', OUT, len(s.encode('utf-8')), 'octets')
