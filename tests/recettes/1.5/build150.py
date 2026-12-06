"""nexus-v1.5.html = nexus-v1.4.html + (1) bouton « Activer le GPU ? » avec guide pas à pas (réglage expérimental, honnête),
(2) schéma pédagogique CPU / GPU (ligne de temps séquentielle vs file + lot parallèle + transfert), libellé ILL, (3) version 1.5.
Aucune autre fonction n'est modifiée. Usage : build150.py nexus-v1.4.html nexus-v1.5.html"""
import sys
SRC, OUT = sys.argv[1], sys.argv[2]
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:120]); s = s.replace(old, new)

# 1. version
rep('NEXUS 1.4 — feuille de style unique', 'NEXUS 1.5 — feuille de style unique')
rep('NEXUS 1.4 — laboratoire pédagogique', 'NEXUS 1.5 — laboratoire pédagogique')

# 2. bouton d'aide à côté du choix CPU / GPU
rep('<option value="webgpu">GPU</option></select></div>',
    '<option value="webgpu">GPU</option></select><button id="btnGpuHelp" type="button" title="Comment activer le GPU dans Chrome">Activer le GPU ?</button></div>')

# 3. guide (popup existant) et liaison
rep("function popup(title, html) { $('modalBody').className = ''; $('modalBody').innerHTML = '<h3>' + esc(title) + '</h3>' + html; if (!$('modal').open) $('modal').showModal(); }",
    "function popup(title, html) { $('modalBody').className = ''; $('modalBody').innerHTML = '<h3>' + esc(title) + '</h3>' + html; if (!$('modal').open) $('modal').showModal(); }\n"
    "/* 1.5 : guide pour le réglage expérimental de Chrome. Une page web ne peut pas changer ce réglage : on l'explique seulement. */\n"
    "function gpuHelp() { popup('Activer le GPU (WebGPU) dans Chrome', '<ol><li>Ouvre <b>chrome://flags</b> dans Chrome (colle l’adresse dans la barre).</li>'"
    " + '<li>Cherche <b>« Unsafe WebGPU »</b>.</li><li>Mets le réglage sur <b>Enabled</b>.</li><li>Relance Chrome, rouvre cette page.</li><li>Choisis <b>GPU</b>, puis <b>Charger</b>.</li></ol>'"
    " + '<p class=\"mini\"><b>Réglage expérimental.</b> Chrome le propose pour tester WebGPU. Le GPU utilisé est celui de Chrome sur ton appareil : rien n’est garanti pour la vitesse. Sur un ordinateur sans GPU, Chrome utilise un calcul logiciel (SwiftShader), qui n’est pas plus rapide que le CPU.</p>'"
    " + '<p class=\"mini\">Si Chrome ne fournit aucun adaptateur, le message de repli donne la raison. Certains appareils sont bloqués par Chrome : voir chrome://gpu, section Dawn, « Blocklisted ».</p>'); }\n"
    "$('btnGpuHelp').onclick = e => { e.stopPropagation(); gpuHelp(); };")

# 4. schéma pédagogique CPU / GPU, placé avant le pipeline (ILL = illustratif, rien de mesuré)
SCHEMA = '''  <div class="sched" id="sched" aria-label="Schéma pédagogique CPU et GPU">
   <div class="lane cpu" id="laneCpu"><b>▦ CPU · une tâche après l’autre</b>
    <div class="seq"><i>tâche 1</i><i>tâche 2</i><i>tâche 3</i><i>…</i></div>
    <small>chaque tâche attend la précédente</small></div>
   <div class="lane gpu" id="laneGpu"><b>◆ GPU · un lot de tâches en parallèle</b>
    <div class="flow"><div class="q"><span>file</span><div class="batch"><i>t1</i><i>t2</i><i>t3</i><i>t4</i></div></div>
     <span class="arr">envoi →</span>
     <div class="unit"><span>blocs parallèles <i class="t ill">ILL</i></span><div class="blocks"><div class="blk"><b>bloc 1</b><small>part 1 des données</small></div><div class="blk"><b>bloc 2</b><small>part 2 des données</small></div><div class="dots">…</div><div class="blk"><b>bloc n</b><small>part n des données</small></div></div><small>même opération dans chaque bloc ; n dépend de l’appareil, non mesuré</small></div>
     <span class="arr">← résultat</span></div>
    <small>l’envoi a un coût : il n’est utile que si le lot est assez gros</small></div>
   <p class="mini">Schéma pédagogique : le nombre de voies est illustratif, et aucune durée n’est mesurée ici. Le pipeline ci-dessous est le même pour le CPU et le GPU ; seul le lieu de calcul change.</p>
  </div>
'''
rep('  <div class="pipe">\n', SCHEMA + '  <div class="pipe">\n')

# 5. styles
CSS = '''.sched{display:grid;gap:6px;margin:2px 0 8px}
.lane{border:1px dashed #2b5870;border-radius:6px;padding:6px 8px;background:#06121c;font-size:11px}
.lane.gpu{border-style:solid;border-color:#7a3a6a;background:#1d0a18}
.lane.on{box-shadow:0 0 0 1px currentColor}
.lane.cpu.on{color:#3fb6d8}.lane.gpu.on{color:#ff6fd8}
.lane>b{display:block;margin-bottom:4px;color:#dde9f2}
.seq,.batch,.voies,.flow{display:flex;gap:4px;flex-wrap:wrap;align-items:center}
.seq i,.batch i{font-style:normal;border-radius:3px;padding:2px 5px;background:#0d2a3a;border:1px solid #3fb6d8;color:#bff2ff}
.batch i{background:#2a0f24;border-color:#ff6fd8;color:#ffd6f3}
.q,.unit{display:flex;flex-direction:column;gap:3px}
.q span,.unit span{color:var(--dim);font-size:10px}
.blocks{display:flex;gap:4px;align-items:center}.blk{border:1px solid #ff6fd8;border-radius:4px;padding:3px 6px;background:#2a0f24;color:#ffd6f3;font-size:10px}.blk b{display:block;font-size:11px}.dots{color:var(--dim);font-size:14px}
.arr{color:var(--dim);font-size:10px;white-space:nowrap}
.lane small{display:block;color:var(--dim);margin-top:3px}
'''
rep('#btnMenu,#devChip,', CSS + '#btnMenu,#devChip,')

# 6. surbrillance de la voie active (même point que la couleur du cadre)
rep("$('cpuBox').classList.toggle('gpu', gpuOn);",
    "$('cpuBox').classList.toggle('gpu', gpuOn); $('laneGpu').classList.toggle('on', gpuOn); $('laneCpu').classList.toggle('on', !gpuOn);")

open(OUT, 'w', encoding='utf-8').write(s); print('écrit', OUT, len(s.encode('utf-8')), 'octets')
