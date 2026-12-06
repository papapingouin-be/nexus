# Schémas illustratifs (ILL) du manuel NEXUS 1.1, rendus en PNG par Chrome.
import os
OUT='/root/work/diag/html'; os.makedirs(OUT,exist_ok=True)
CSS='''<style>
*{box-sizing:border-box;margin:0;padding:0;font-feature-settings:"calt" 0,"liga" 0}
body{font-variant-ligatures:none;font-family:Inter,sans-serif;background:#fff;color:#0f2433}
.wrap{width:1600px;padding:48px 56px;background:#fff}
.dark{background:radial-gradient(ellipse at 20% 0%,#123348 0%,#071420 55%,#050d15 100%);color:#e6f6fb}
h1{font:800 44px Inter;letter-spacing:-.5px}
.k{font:600 15px 'JetBrains Mono';letter-spacing:2px;text-transform:uppercase;color:#0e7490}
.row{display:flex;align-items:stretch;gap:0}
.box{border-radius:18px;padding:22px 22px;border:2px solid #cfe3ea;background:#f6fbfd;flex:1}
.box h3{font:700 24px Inter;margin-bottom:8px}
.box p{font:400 18px/1.4 Inter;color:#35505e}
.arr{display:flex;align-items:center;justify-content:center;width:46px;font:700 30px Inter;color:#94b8c6}
.mono{font-family:'JetBrains Mono'}
.num{display:inline-flex;width:40px;height:40px;border-radius:50%;align-items:center;justify-content:center;font:800 20px Inter;color:#fff;margin-bottom:10px}
.tag{display:inline-block;font:700 14px 'JetBrains Mono';padding:3px 8px;border-radius:6px;border:1.5px solid currentColor;margin-right:6px}
.cap{font:500 17px Inter;color:#5a7380;margin-top:22px}
</style>'''
C={'teal':'#0e7490','cyan':'#06b6d4','vio':'#7c3aed','amb':'#d97706','pink':'#db2777','grn':'#059669','red':'#dc2626','navy':'#0f2433'}
def page(name,body,cls='wrap'):
    open(f'{OUT}/{name}.html','w').write(f'<html><head><meta charset=utf-8>{CSS}</head><body><div id=d class="{cls}">{body}</div></body></html>')
def chain(items,off=0):
    h='<div class=row>'
    for i,(t,p,c) in enumerate(items):
        if i: h+='<div class=arr>→</div>'
        h+=f'<div class=box style="border-color:{c}33;background:{c}0d"><div class=num style="background:{c}">{i+1+off}</div><h3 style="color:{c}">{t}</h3><p>{p}</p></div>'
    return h+'</div>'

# 0. Couverture
tok=''.join(f'<span style="display:inline-block;margin:5px;padding:8px 12px;border:1.5px solid #22d3ee88;border-radius:8px;font:600 22px DejaVu Sans Mono;color:#a5f3fc;background:#22d3ee14">{t}</span>' for t in ['&lt;&#8204;|im_start|&#8204;&gt;','user','How','often','must','the','R','-','17','relay','…'])
bars=''.join(f'<div style="display:flex;align-items:center;gap:14px;margin:7px 0"><span style="width:110px;font:600 21px JetBrains Mono;color:#e9d5ff">{w}</span><div style="height:20px;width:{p*5}px;border-radius:6px;background:linear-gradient(90deg,#a855f7,#ec4899)"></div><span style="font:500 18px JetBrains Mono;color:#f0abfc">{p} %</span></div>' for w,p in [('every',58),('once',17),('each',9),('twice',6),('…',3)])
layers=''.join(f'<div style="height:30px;margin:7px 0;border-radius:8px;border:1.5px solid #22d3ee66;background:linear-gradient(90deg,#0e749044,#7c3aed44);opacity:{1-i*0.08}"></div>' for i in range(8))
page('00-couverture',f'''<div style="display:flex;gap:36px;align-items:center;height:620px">
<div style="flex:1.1"><div style="font:700 16px JetBrains Mono;letter-spacing:3px;color:#67e8f9;margin-bottom:18px">1 · TOKENS</div>{tok}</div>
<div style="flex:.8"><div style="font:700 16px JetBrains Mono;letter-spacing:3px;color:#67e8f9;margin-bottom:18px">2 · TRANSFORMEUR</div>{layers}<div style="font:500 16px JetBrains Mono;color:#7dd3fc;margin-top:8px">attention · MLP · ×30 couches</div></div>
<div style="flex:1"><div style="font:700 16px JetBrains Mono;letter-spacing:3px;color:#f0abfc;margin-bottom:18px">3 · MOT SUIVANT</div>{bars}</div></div>
<div style="font:500 16px JetBrains Mono;color:#5eead4;opacity:.8">ILL · illustration : les valeurs sont un exemple, pas une mesure du modèle</div>''','wrap dark')

# 1. Progression
lv=[('Démarrer','Installer, charger, lire l’écran, première génération','Ch. 1–3',C['teal']),
    ('Comprendre','Tokens, transformeur, prefill/decode, choix du mot, mesures','Ch. 4–8',C['cyan']),
    ('Connecter','Embeddings, index local, RAG','Ch. 9–11',C['vio']),
    ('Agir','Outils sous contrôle, circuits traçables','Ch. 12–13',C['amb']),
    ('Évaluer','Exercices, résultats, projet final','Ch. 14–15',C['pink'])]
st=''
for i,(t,p,ch,c) in enumerate(lv):
    st+=f'<div style="position:absolute;left:{i*296}px;bottom:0;width:280px;height:{170+i*85}px;border-radius:18px 18px 0 0;background:linear-gradient(180deg,{c}22,{c}08);border:2px solid {c}55;border-bottom:none;padding:22px"><div style="font:800 15px JetBrains Mono;letter-spacing:2px;color:{c}">NIVEAU {i+1} · {ch}</div><div style="font:800 30px Inter;color:{c};margin:8px 0">{t}</div><div style="font:400 18px/1.4 Inter;color:#35505e">{p}</div></div>'
page('01-progression',f'<div class=k>Votre progression</div><h1 style="margin:6px 0 26px">Cinq niveaux, du clic au projet évalué</h1><div style="position:relative;height:560px">{st}</div><div class=cap>Chaque niveau s’appuie sur le précédent. Les exercices intégrés à NEXUS jalonnent les niveaux 1 à 4 ; le niveau 5 les rassemble.</div>')

# 2. Contrat
cards=[('OBS','Observée','Lue ou mesurée pendant l’exécution, sur votre machine.','IDs des tokens · mémoire WASM · TTFT',C['grn']),
       ('EST','Estimée','Calculée par une formule, avec ses hypothèses affichées.','taille du cache K/V · nombre de paramètres',C['amb']),
       ('ILL','Illustrative','Schéma ou exemple pédagogique, pas une donnée du modèle.','dessins d’animation · matrice 3×3 d’exemple',C['vio']),
       ('N.D.','Non disponible','Le moteur ou le navigateur ne l’expose pas. Jamais affichée comme zéro.','activations · mémoire du GPU',C['red'])]
h='<div class=row style="gap:24px">'
for b,t,p,e,c in cards:
    h+=f'<div class=box style="border-color:{c}55;background:{c}0c"><span class=tag style="color:{c};font-size:22px">{b}</span><h3 style="color:{c};margin-top:14px;font-size:28px">{t}</h3><p>{p}</p><p style="margin-top:14px;font:500 16px JetBrains Mono;color:{c}">ex. {e}</p></div>'
page('02-contrat',f'<div class=k>Contrat de mesure</div><h1 style="margin:6px 0 30px">Chaque valeur dit d’où elle vient</h1>{h}</div><div class=cap>Règle du manuel : un chiffre cité sans son statut est une réponse incomplète.</div>')

# 3. Pipeline génération
page('03-pipeline',f'<div class=k>Une génération, de bout en bout</div><h1 style="margin:6px 0 30px">Du texte au texte, en neuf étapes</h1>'+chain([
 ('Gabarit','Votre message est inséré dans la conversation balisée.',C['teal']),
 ('Tokenizer','Le texte devient une suite d’IDs.',C['teal']),
 ('Prefill','Tout le prompt traverse le réseau d’un coup.',C['cyan'])],0)+'<div style="height:18px"></div>'+chain([
 ('Blocs','Attention puis MLP, couche après couche.',C['vio']),
 ('Logits','Un score pour chaque token du vocabulaire.',C['vio']),
 ('Sélection','Filtres puis tirage : un ID est choisi.',C['pink'])],3)+'<div style="height:18px"></div>'+chain([
 ('Boucle','L’ID rejoint le contexte ; un pas de decode.',C['amb']),
 ('Arrêt','Token de fin, limite, ou ■ Arrêter.',C['amb']),
 ('Décodeur','Les IDs redeviennent du texte.',C['grn'])],6)+'<div class=cap>D’après le panneau « ? Comprendre » de NEXUS 1.1. Les animations de la vue Inférence suivent ces étapes au rythme des événements réels du moteur.</div>')

# 4. Prefill / decode / KV
blocks='<div style="display:flex;align-items:flex-end;gap:10px;height:230px">'
blocks+=f'<div style="width:420px;height:200px;border-radius:14px;background:{C["cyan"]}22;border:2px solid {C["cyan"]};display:flex;flex-direction:column;align-items:center;justify-content:center;font:800 26px Inter;color:{C["teal"]}">PREFILL<span style="font:500 17px Inter">tout le prompt, 1 passage</span></div>'
for i in range(8):
    blocks+=f'<div style="width:90px;height:70px;border-radius:12px;background:{C["amb"]}22;border:2px solid {C["amb"]};display:flex;align-items:center;justify-content:center;font:700 17px Inter;color:{C["amb"]}">decode {i+1}</div>'
blocks+='</div>'
kv='<div style="display:flex;align-items:flex-end;gap:10px;height:210px;margin-top:14px">'
kv+=f'<div style="width:420px;font:600 18px Inter;color:#35505e;align-self:center">Cache K/V : une position de plus à chaque pas<br><span style="font:500 16px JetBrains Mono;color:{C["vio"]}">2 × couches × têtes K/V × dim × positions × octets</span></div>'
for i in range(8):
    kv+=f'<div style="width:90px;height:{80+i*16}px;border-radius:10px;background:linear-gradient(180deg,{C["vio"]}33,{C["vio"]}11);border:2px solid {C["vio"]}88"></div>'
kv+='</div>'
page('04-prefill-decode',f'<div class=k>Générer un texte</div><h1 style="margin:6px 0 22px">Un passage lourd, puis un token par pas</h1>{blocks}<div style="font:600 16px JetBrains Mono;color:#5a7380;margin:6px 0 0 0">temps →  le TTFT (délai du 1er token) contient surtout le prefill</div>{kv}<div class=cap>ILL : proportions illustratives. Les durées réelles se lisent dans ⌁ Mesures (OBS) ; la taille du cache dans la cellule Cache K/V (EST sur GPU).</div>')

# 5. Chaîne de sélection
page('05-selection',f'<div class=k>Choisir le mot suivant</div><h1 style="margin:6px 0 30px">L’ordre exact appliqué par NEXUS</h1>'+chain([
 ('Logits','Score brut de chaque token (vocabulaire entier).',C['vio']),
 ('Pénalité','Baisse les tokens déjà produits.',C['amb']),
 ('Température','Divise les scores : T&lt;1 resserre, T&gt;1 aplatit.',C['pink']),
 ('top-k','Garde les k meilleurs (0 = désactivé).',C['teal']),
 ('top-p','Garde la plus petite masse ≥ p.',C['cyan']),
 ('Tirage','u = H(graine, pas) choisit l’ID.',C['grn'])])+'<div class=cap>Transformers.js 3.8.1 ignore top-p : NEXUS neutralise les filtres intégrés et applique lui-même cette chaîne. Mode glouton = toujours le premier candidat.</div>')

# 6. Embedding
pts=[('How do I restart the relay?',380,170,C['teal']),('Procedure to reset the R-17 relay',470,230,C['teal']),('The greenhouse plants need water',980,420,C['amb']),('A kitten is napping on the couch',820,110,C['vio']),('The cat sleeps on the sofa',900,170,C['vio'])]
sv='<svg width="1480" height="520" style="background:#f6fbfd;border-radius:18px;border:2px solid #cfe3ea">'
sv+='<line x1="120" y1="470" x2="1420" y2="470" stroke="#9fbfcc" stroke-width="2"/><line x1="120" y1="470" x2="120" y2="40" stroke="#9fbfcc" stroke-width="2"/>'
for t,x,y,c in pts:
    sv+=f'<line x1="120" y1="470" x2="{x}" y2="{y}" stroke="{c}" stroke-width="2" stroke-dasharray="6 6" opacity=".5"/><circle cx="{x}" cy="{y}" r="13" fill="{c}"/><text x="{x+22}" y="{y+7}" font-family="Inter" font-size="22" font-weight="600" fill="{c}">{t}</text>'
sv+='<path d="M 300 395 A 160 160 0 0 1 335 345" stroke="#0e7490" stroke-width="3" fill="none"/><text x="345" y="400" font-family="Inter" font-size="20" fill="#0e7490" font-weight="700">petit angle = sens proche</text></svg>'
page('06-embedding',f'<div class=k>Le sens en vecteurs</div><h1 style="margin:6px 0 24px">Des phrases proches pointent dans la même direction</h1>{sv}<div class=cap>ILL : projection en 2 dimensions pour l’intuition. Les vrais vecteurs ont 384 dimensions ; la similarité cosinus se lit dans la vue Embedding (OBS).</div>')

# 7. Index
page('07-index',f'<div class=k>Indexer et chercher</div><h1 style="margin:6px 0 30px">Découper, encoder, ranger, comparer</h1>'+chain([
 ('Extraction','Texte brut du fichier (.txt, .md, .csv, .json, .html).',C['teal']),
 ('Découpage','Passages par phrases ou caractères, avec chevauchement.',C['cyan']),
 ('Encodage','Un vecteur de 384 nombres par passage.',C['vio']),
 ('Stockage','IndexedDB du navigateur + signature de l’encodeur.',C['grn']),
 ('Recherche','Question encodée, cosinus avec chaque passage, top-k.',C['amb'])])+'<div class=cap>Un index ne fonctionne qu’avec l’encodeur qui l’a construit : NEXUS vérifie sa signature (empreinte du poids, dimension, préfixes, pooling).</div>')

# 8. RAG
page('08-rag',f'<div class=k>RAG</div><h1 style="margin:6px 0 30px">Donner des documents à lire, pas des connaissances</h1>'+chain([
 ('Question','« How often must the R-17 relay be inspected? »',C['teal']),
 ('Recherche','Passages classés par cosinus dans l’index.',C['vio']),
 ('Budget','Tokens comptés exactement ; ce qui dépasse n’entre pas.',C['amb']),
 ('Prompt','Consigne + passages numérotés [1], [2]… + question.',C['cyan']),
 ('Réponse','Le LLM génère ; les sources restent affichées.',C['grn'])])+'<div class=cap>Le RAG ne supprime pas les hallucinations : si le bon passage manque ou si le modèle le lit mal, la réponse peut rester fausse.</div>')

# 9. Outils
page('09-outils',f'<div class=k>Outils</div><h1 style="margin:6px 0 30px">Le modèle propose, NEXUS contrôle</h1>'+chain([
 ('Proposition','Le modèle écrit &lt;tool_call&gt;…',C['vio']),
 ('Analyse','Balise trouvée, JSON lu.',C['teal']),
 ('Validation','Schéma strict, aucune conversion.',C['red']),
 ('Autorisation','auto · ask · off',C['amb']),
 ('Exécution','Fonction locale, jamais eval.',C['grn']),
 ('Réinjection','Résultat renvoyé au modèle.',C['cyan'])])+'<div class=cap>Aucun code produit par le modèle n’est exécuté : seulement 4 fonctions locales (calculator, convert_units, days_between, text_stats), avec un nombre d’appels borné (1 à 5).</div>')

# 10. Exercice POE
page('10-exercice',f'<div class=k>Méthode des exercices</div><h1 style="margin:6px 0 30px">Prédire, observer, comparer, expliquer</h1>'+chain([
 ('Consigne','Lisez l’objectif et les réglages imposés.',C['teal']),
 ('Prédiction','Écrivez ce que vous pensez voir, avant de lancer.',C['vio']),
 ('Observation','▶ lance le vrai moteur. Rien n’est simulé.',C['cyan']),
 ('Comparaison','Chaque critère : ✓ vérifié, ✗ écart, ◐ non évalué.',C['amb']),
 ('Explication','Répondez aux questions, puis ouvrez le corrigé.',C['grn'])])+'<div class=cap>Un écart entre votre prédiction et l’observation n’est pas un échec : c’est l’information la plus utile de la séance.</div>')

# 11. Circuits
page('11-circuits',f'<div class=k>Circuits</div><h1 style="margin:6px 0 30px">Un système, c’est des briques reliées par des types</h1>'+chain([
 ('entree','Texte',C['teal']),('encodeur','Texte → Vecteur',C['vio']),('recherche','Vecteur → Passages',C['vio']),('prompt','Passages + Texte → Prompt',C['cyan']),('llm','Prompt → Réponse',C['pink']),('sortie','Réponse',C['grn'])])+'<div class=cap>8 types de composants, 5 types de données. Vérification avant calcul, trace exportable et rejouable sans recalcul.</div>')
print('ok')
