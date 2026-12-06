# NEXUS 0.33 — instrumentation mémoire et performances

**Date : 4 décembre 2026 · Fichier : `nexus-v0.33.html` (154 047 octets) · SHA-256 : `d73e965dce82d53e6caa68bebc7506d417c1b529e311f310dc43429a5cbf2643`**
**Départ : `nexus-v0.32.html`, qui n'a pas été modifié. `nexus-v0.28.html` reste la base graphique figée.**

## En bref

La 0.33 répond à trois questions que la 0.32 mélangeait encore :
1. **Qu'est-ce qui est mesuré, et comment ?** Chaque valeur affichée a une nature, une source écrite et une horloge.
2. **Cache estimé ou mémoire allouée ?** Ce sont deux grandeurs différentes, désormais affichées séparément. On a aussi observé que le cache K/V n'est pas dans la mémoire WASM.
3. **Où passe le temps ?** Le délai au premier token est décomposé en 5 segments. Le decode est décrit par des distributions, pas seulement une moyenne.

## Ce qui change

### 1. Provenance de chaque mesure
- Nouvel inspecteur **⌁ Mesures**, qui remplace « Télémétrie ». Un tableau liste chaque valeur : groupe, grandeur, valeur, nature (OBS / EST / ILL / N.D.), source ou méthode, et horloge (page, worker, ou les deux).
- Horloge commune : le worker horodate ses événements avec `performance.timeOrigin + performance.now()`, et la page les convertit dans sa propre horloge. **Correction apportée pendant la recette** : l'heure à laquelle la page *reçoit* un message n'est pas l'heure de l'événement. La page peut avoir plusieurs millisecondes de retard, ce qui donnait un segment négatif (FAIL PERF-01 au premier passage). Les événements du worker sont donc désormais horodatés dans le worker.
- Chargement décomposé en jalons mesurés dans le worker : démarrage, lecture de config.json, binaire WASM validé, runtime JS importé, session ONNX créée (poids lus), puis prêt.

### 2. Mémoire : alloué, identifié, indisponible
- **Barre RAM en deux niveaux.** Une barre fine montre la mémoire **allouée** (capacité WASM observée). Une barre épaisse montre les **données identifiées** : poids (taille du fichier), K/V observé, IDs. Les deux sont sur la même échelle en octets et ne sont jamais additionnées.
- La cellule **Cache K/V** affiche la valeur observée et la formule à côté (« formule = 65,54 Ko (EST) »). Avant un run, elle affiche le coût par position (pour SmolLM2 135M : « +46,08 Ko par position (EST, fp32) »).
- **Fait observé** : les tenseurs `present.*` du cache sont des tableaux JavaScript du worker, **hors de la mémoire WASM**. ONNX Runtime Web les recopie à chaque passage. Le cache n'est donc pas « dans » la capacité WASM affichée, et l'interface le dit. La 0.32 laissait penser le contraire en dessinant le cache à l'intérieur du cadre WASM.
- Inspecteur **Mémoire** (clic sur la barre ou sur « Activations ») en trois sections :
  1. Alloué : capacité WASM actuelle, à la fin du chargement, et au début, au pic et à la fin du run. Heap JS de la page. Heap JS du worker, indisponible dans Chromium. Mesure détaillée par contexte indisponible, car `crossOriginIsolated = false` en file://.
  2. Données identifiées : poids, K/V observé, K/V estimé, IDs.
  3. Non disponible : activations, occupation physique, RAM système.
  L'inspecteur trace aussi, sur deux échelles distinctes et annoncées, la capacité WASM et le K/V au fil du run.
- Rappel affiché : la capacité WASM ne rétrécit jamais pendant la vie du worker. Une valeur stable après un run ne prouve ni une fuite ni une libération.
- L'inspecteur **Cache K/V** compare l'estimé et l'observé passage par passage, et ajoute un paragraphe « Cache estimé ≠ mémoire allouée ».

### 3. Performances du run
- **Délai au premier token décomposé** (barre empilée et tableau) :
  1. envoi de la demande au worker ;
  2. gabarit et tokenisation ;
  3. préparation des tenseurs ;
  4. passage prefill ;
  5. sélection, décodage, envoi.
  La somme est égale au TTFT.
- **Decode** : distributions (n, min, médiane, p90, max) de la durée de `forward()` côté worker et de l'intervalle entre IDs côté page. L'écart entre les deux est expliqué : c'est le travail hors réseau de neurones (sélection sur V logits, tirage, décodage, messages).
- Nuage de points « durée d'un passage decode selon la longueur du cache ».
- **Historique des runs de la page** (12 derniers), pour comparer avec la même méthode. L'inspecteur rappelle les conditions d'une comparaison honnête : même prompt, mêmes paramètres, premier run à froid écarté.
- L'arrêt indique maintenant **à quel pas le worker a reçu la demande**. Voir les constats plus bas.

### 4. Réinitialisation propre
- **Correction d'un défaut latent** : le débit glissant de la 0.32 utilisait un compteur global partagé entre les runs. Si un run démarrait moins d'une seconde après la fin du précédent, le premier échantillon pouvait être négatif. Le débit glissant est maintenant calculé à partir des horodatages des IDs du run courant (fenêtre de 8 s), sans état partagé.
- Chaque ▶ crée un run numéroté dont tous les compteurs partent de zéro. Les compteurs sont gelés à la fin et le run est archivé en résumé.
- Le déchargement efface tout ce qui appartient à la session : capacité WASM, jalons, graphe, config. Seul l'historique résumé des runs est conservé.

### 5. Inspecteurs tokenisation et architecture
- **Tokenizer** : essai libre. On tape un texte, et le tokenizer du modèle chargé le découpe (sans gabarit). L'inspecteur affiche les caractères, octets UTF-8, tokens, caractères par token, et vérifie que décoder les IDs redonne le texte. Il liste aussi la taille du vocabulaire et les tokens spéciaux avec leur ID.
- **◫ Architecture** (nouveau bouton) :
  - Entrées et sorties **réelles** du graphe ONNX (OBS), par exemple `past_key_values.*` et `present.*`.
  - Structure d'un passage avec les formes des matrices (EST, déduite de config.json).
  - Grandeurs dérivées avec leur calcul : D, ratio GQA, K/V par position en fp32 et fp16, K/V à pleine fenêtre, paramètres.
  - config.json brut.

## Invariants conservés
- Moteur inchangé : Transformers.js 3.8.1, ONNX Runtime Web WASM, 1 thread, Worker Blob, fichiers locaux, file://. Aucun réseau après acquisition (0 requête pendant la recette).
- Sélecteur, animations événementielles, relecture et poids visibles identiques à la 0.32.
- Aucune dépendance ni arborescence modifiée.

## Recette

Chromium 158 (Playwright), **file://**, runtime 3.8.1 issu du paquet npm. Les modèles sont des **packs de test ONNX à poids aléatoires** portant les noms de fichiers de SmolLM2 (2 couches, 3 couches, pack biaisé vers EOS). Le texte produit n'a pas de sens, mais tout le chemin réel est exercé.

Résultat : **45 PASS / 0 FAIL** (deux exécutions complètes identiques).

Nouveaux scénarios 0.33 :

| ID | Statut | Preuve |
|---|---|---|
| LOAD-04 | PASS | Jalons du worker en ms depuis Charger : start 14 → config 15 → wasm 80 → js 196 → session 784 → prêt 785. Ordre croissant, total cohérent |
| PROV-01 | PASS | Registre : 33 valeurs, chacune avec nature et source écrite ; toutes les N.D. affichées « — » |
| MEM-01 (estimé ≠ alloué) | PASS | Trois lignes distinctes : K/V observé 65 536 o (OBS), K/V estimé 65 536 o (EST), capacité WASM 16 777 216 o (OBS). Formule = observation sur 40 passages. Tenseurs K/V **hors mémoire WASM** (observé) |
| MEM-02 (trace du run) | PASS | Capacité WASM début, pic et fin relevés ; 42 relevés horodatés du « run-start » au « run-end » |
| MEM-03 (inspecteurs) | PASS | Mesures : 33 lignes, TTFT en 5 segments. Mémoire : sections alloué / identifié / non disponible, trace dessinée |
| PERF-01 (TTFT décomposé) | PASS | 17,3 ms = 2,5 + 0,3 + 0,7 + 2,0 + 11,8 ; somme exacte ; segment prefill = forward() mesuré. **FAIL au premier passage** (segment −8,4 ms), corrigé par l'horodatage côté worker |
| PERF-02 (decode) | PASS | 39 forward (médiane 0,50 ms, p90 0,70) ; 39 intervalles (médiane 6,4 ms) ; débit 136,5 tok/s = (n−1)/(dernier − premier) |
| RESET-01 | PASS | Run n°11 lancé dans la même milliseconde que la fin du n°10 : métriques « — », débit glissant vide, K/V pic 0, mémoire du run vide ; n°10 archivé avec ses 40 IDs ; aucune valeur de débit négative |
| RESET-02 (déchargement) | PASS | Capacité WASM « — » (N.D.), jalons effacés, graphe oublié ; historique résumé conservé |
| TOK-01 | PASS | 49 caractères → 20 tokens réels, 2,45 caractères par token, décodage = texte d'origine ; tokens spéciaux listés |
| ARCH-01 | PASS | Graphe observé : 7 entrées, 5 sorties dont past_key_values.* / present.* ; K/V par position 512 o en fp32 = 2×L×Hkv×D×4 |

Non-régression 0.30 à 0.32 : 34/34 PASS. Ces scénarios couvrent démarrage, navigation, packs incomplet et corrompu, chargement, génération, KV = formule, prefill/decode, top-k/top-p, historique, arrêt, déchargement, second pack, EOS, animations, relecture, 0 requête réseau, 0 erreur JS, et les écrans 1366, 1700 et 900 px.

| ID | Statut | Preuve |
|---|---|---|
| **Recette avec SmolLM2-135M-Instruct réel** | **NON EXÉCUTÉ** | Hugging Face et jsDelivr sont bloqués dans mon environnement. À confirmer de votre côté |
| Rendu sur votre navigateur et machine | NON EXÉCUTÉ | À confirmer de votre côté |

**Modification du script de recette (RUN-03)** : avec le pack de test, très rapide, le clic Playwright sur ■ arrivait parfois après une fin EOS. Le critère « au plus 2 IDs après le clic » mesurait aussi la file de messages déjà émis. Le test demande maintenant l'arrêt depuis la page et vérifie la vraie propriété : **au plus 1 ID calculé après réception de l'arrêt par le worker** (observé : reçu après 19 IDs, fin à 20).

Fichiers : `recette-0.33/recette033.js`, `recette-0.33/recette033.log`, `recette-0.33/build_testpack.py`. Captures `recette-0.33/captures/` : 20 Mesures, 21 Mémoire, 22 Architecture, 23 essai du tokenizer, plus les vues générales.

## Constats utiles pour la suite
1. **Le cache K/V vit hors de la mémoire WASM** et il est recopié à chaque passage. Sur SmolLM2 135M, c'est 46 080 o par position en fp32, soit 4,61 Mo à 100 positions. Cela fait partie du coût d'un pas decode. À vérifier sur SmolLM2 réel.
2. **La page peut prendre du retard sur le worker** quand le modèle est très rapide : 12 IDs de retard avec le pack de test. Avec SmolLM2 sur CPU (environ 10 à 25 tok/s), ce retard devrait être négligeable. L'inspecteur Mesures permet de le vérifier : comparer l'intervalle entre IDs et la durée de forward().
3. Sur le pack de test, le segment « sélection, décodage, envoi » domine le TTFT. Avec SmolLM2 (vocabulaire de 49 152), la sélection coûtera plus cher, mais le prefill aussi : à observer.

## Points à vérifier avec SmolLM2 réel
- Mesures → « Chargement de la session » : le jalon « session ONNX créée » doit concentrer l'essentiel du temps.
- Mémoire : la capacité WASM doit dépasser nettement la taille du fichier q4. Cela n'est pas interprété, car le runtime peut dé-quantifier ou copier les poids.
- K/V observé = formule (46 080 o par position en fp32), à vérifier dans l'inspecteur Cache K/V.
- Architecture : 30 couches, 9 têtes, 3 têtes K/V, D = 64, paramètres 134 515 008.

## Limites connues
- Les horloges page et worker sont alignées par `performance.timeOrigin`, à environ 1 ms près. Seuls les segments « envoi » et « sélection, décodage, envoi » franchissent cette frontière.
- Le heap JS du worker n'est pas exposé par Chromium. La mesure détaillée par contexte exige une page isolée, impossible en file:// sans serveur. Ces deux valeurs sont N.D.
- L'estimation des paramètres et la structure supposent une architecture de type Llama. Sur le pack de test (architecture simplifiée), l'estimation est fausse, et c'est signalé.
- L'item roadmap « manifeste / intégrité des modèles » (prévu en 0.31, numéro utilisé par le correctif) reste à faire. Je propose de l'intégrer en 0.34 avec la comparaison reproductible des modèles.

## Retour arrière
Rouvrir `nexus-v0.32.html` (ou une version antérieure). Aucune dépendance ni aucun fichier local modifié.
