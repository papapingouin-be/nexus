# NEXUS 3.5 = 3.4 + Préférences réorganisées (modèle/runtime, un seul contrôle CPU/GPU) + parcours pédagogique masqué
import sys, hashlib
SRC, OUT = sys.argv[1:3]
h = open(SRC, encoding='utf-8').read()
def rep(old, new):
    global h
    assert h.count(old) == 1, (h.count(old), old[:80]); h = h.replace(old, new)
# Stockage : les lignes modèle / runtime quittent le cadre
rep('''   <div class="prefgrid"><button type="button" onclick="$('btnManage').click()">Dir/Files</button></div>
   <div id="packLines"></div>
  </section>''', '''   <div class="prefgrid"><button type="button" onclick="$('btnManage').click()">Dir/Files</button></div>
  </section>''')
# Préférences : groupes Modèle (charger, gérer, état SmolLM2 / EN RAM / Runtime 3.8.1, téléchargement), Calcul (un seul contrôle CPU/GPU), Outils, Réglages
rep('''  <section class="box" id="prefsBox"><span class="ttl">⚙ PRÉFÉRENCES</span>
   <div class="prefgrid">
    <button type="button" onclick="$('btnSettings').click()">Pref</button>
    <span>Transformer · 3.8.1</span>
    <button id="btnLoad" disabled>Charger</button><button id="btnManage">Gérer</button>
    <select id="devSel" aria-label="Backend de calcul"><option value="wasm">CPU</option><option value="webgpu">GPU</option></select><button id="btnGpuHelp" type="button" title="Comment activer le GPU dans Chrome">Activer le GPU ?</button>
    <button id="btnWizard" type="button" title="Assistant de démarrage pas à pas">Assistant</button>
    <button id="toolToggle" type="button" title="Proposer les outils locaux au modèle">○ Outils</button>
    <button type="button" onclick="document.querySelector('[data-mode=acquire]').click()">Téléchargement</button>
   </div>
  </section>''', '''  <section class="box" id="prefsBox"><span class="ttl">⚙ PRÉFÉRENCES</span>
   <small class="pgl">MODÈLE</small>
   <div class="prefgrid pg2"><button id="btnLoad" disabled>Charger</button><button id="btnManage">Gérer</button></div>
   <div id="packLines"></div>
   <div class="prefgrid"><button type="button" onclick="document.querySelector('[data-mode=acquire]').click()">Téléchargement</button></div>
   <small class="pgl">Calcul</small>
   <div class="prefgrid"><select id="devSel" aria-label="Backend de calcul"><option value="wasm">CPU</option><option value="webgpu">GPU</option></select><button id="btnGpuHelp" type="button" hidden title="Comment activer le GPU dans Chrome">Activer le GPU ?</button></div>
   <div class="prefgrid pgsep"><button id="toolToggle" type="button" title="Proposer les outils locaux au modèle">○ Outils</button></div>
   <div class="prefgrid pg2 pgsep"><button type="button" onclick="$('btnSettings').click()">Pref</button><button id="btnWizard" type="button" title="Assistant de démarrage pas à pas">Assistant</button></div>
  </section>''')
rep('''    <div class="stgc na"><b>▱ HDD</b><small>taille et vitesse : non accessible depuis le navigateur</small></div>
    <div class="stgc na"><b>▱ SSD</b><small>taille et vitesse : non accessible depuis le navigateur</small></div>
    <div class="stgc na"><b>▱ USB</b><small>taille et vitesse : non accessible depuis le navigateur</small></div>
    <div class="stgc na"><b>▱ RAMDISK</b><small>taille et vitesse : non accessible depuis le navigateur</small></div>
''', '''    <div class="stgicons"><div class="stgi na" title="taille et vitesse : non accessible depuis le navigateur"><svg viewBox="0 0 28 20" aria-hidden="true"><rect x="3" y="2" width="22" height="16" rx="2"/><circle cx="12" cy="10" r="5"/><circle cx="12" cy="10" r="1"/><path d="M20 15h2"/></svg><b>HDD</b><i class="t nd">N.D.</i></div><div class="stgi na" title="taille et vitesse : non accessible depuis le navigateur"><svg viewBox="0 0 28 20" aria-hidden="true"><rect x="3" y="3" width="22" height="14" rx="2"/><rect x="7" y="6" width="6" height="8"/><rect x="15" y="6" width="6" height="8"/></svg><b>SSD</b><i class="t nd">N.D.</i></div><div class="stgi na" title="taille et vitesse : non accessible depuis le navigateur"><svg viewBox="0 0 28 20" aria-hidden="true"><rect x="2" y="6" width="17" height="9" rx="2"/><path d="M19 8h6v5h-6"/><path d="M21 10h1M23 10h1"/></svg><b>USB</b><i class="t nd">N.D.</i></div><div class="stgi na" title="taille et vitesse : non accessible depuis le navigateur"><svg viewBox="0 0 28 20" aria-hidden="true"><rect x="2" y="5" width="24" height="9" rx="1"/><path d="M5 14v3M9 14v3M13 14v3M17 14v3M21 14v3"/><rect x="5" y="7.5" width="4" height="4"/><rect x="12" y="7.5" width="4" height="4"/><rect x="19" y="7.5" width="4" height="4"/></svg><b>RAMDISK</b><i class="t nd">N.D.</i></div></div>
    <small class="stgicap">HDD · SSD · USB · RAMDISK : taille et vitesse : non accessible depuis le navigateur</small>
''')
CSS = '''
/* ===== V3.5 ===== */
/* Préférences : groupes Modèle / Calcul / Outils / Réglages ; SmolLM2, EN RAM, complet et Runtime 3.8.1 affichés ici */
#prefsBox{gap:3px}
#prefsBox .pgl{font:bold 9.5px var(--mono);letter-spacing:.5px;color:#8fe6ff;text-transform:uppercase;margin-top:2px}
#prefsBox .prefgrid{grid-template-columns:minmax(0,1fr)}
#prefsBox .prefgrid.pg2{grid-template-columns:repeat(2,minmax(0,1fr))}
#prefsBox .pgsep{border-top:1px solid #1d4a5e;padding-top:4px;margin-top:2px}
#prefsBox #packLines{display:flex;flex-direction:column;gap:1px;padding:2px 0}
#prefsBox .packline{flex-wrap:wrap;column-gap:6px;row-gap:0}
#prefsBox .packline>span:first-child{overflow-wrap:anywhere;min-width:0}
#btnGpuHelp[hidden]{display:none!important}
/* Stockage : HDD, SSD, USB, RAMDISK en petites icônes (même information, une seule légende) */
.stgicons{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px}
.stgi{display:flex;flex-direction:column;align-items:center;gap:1px;border:1px dashed #2b5870;border-radius:4px;padding:3px 2px;background:#06121c;color:#6f8394;min-width:0;cursor:help}
.stgi svg{width:28px;height:20px;fill:none;stroke:currentColor;stroke-width:1.3}
.stgi b{font:bold 9.5px var(--mono);color:#8fa4b4;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.stgicap{font-size:10px;color:#6f8394;overflow-wrap:anywhere}
/* Parcours pédagogique masqué dans la vue principale (texte et étapes) */
#sched>.mini,#sched>.steps{display:none!important}
'''
i = h.index('</style>'); h = h[:i] + CSS + h[i:]
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest())
