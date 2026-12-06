# NEXUS 0.30 — livraison et recette

**Date : 4 décembre 2026 · Fichier : `nexus-v0.30.html` (107 912 octets) · SHA-256 : `7a06d1dbd3ac33eb8e3b340191caf8fff23f549f26255f2abf8cefac4db46b40`**
**Départ : `nexus-v0.28.html`, SHA-256 `2151e8ca…04fddf2`, identique à celle du dossier de référence. La V0.28 n'est pas modifiée.**

Statut : **version expérimentale**. Le moteur réel a été exécuté de bout en bout en `file://`, mais avec un pack de test à poids aléatoires. La recette avec SmolLM2 135M n'a pas été exécutée (voir § 4).

## 1. Ce qui change

### Justesse pédagogique (contrat observé / estimé / illustratif / indisponible)

| Sujet | V0.28 | 0.30 |
|---|---|---|
| Nature des valeurs | Mentions dispersées, « aucune valeur simulée » | Chaque valeur porte un badge écrit : **OBS**, **EST**, **ILL** ou **N.D.** Une fenêtre « Contrat de mesure » les définit. Une valeur inconnue s'affiche « — », jamais 0. |
| Sélection du token | Graphique décoratif (barres fixes 25/45/33/70…) | **Vrais candidats** : les 8 plus probables selon le modèle, avec la probabilité brute (T=1) → la probabilité après filtres, les candidats exclus barrés, l'ID tiré mis en évidence, l'entropie et la taille du noyau. |
| top-p | Envoyé à Transformers.js, qui **l'ignore** (vérifié dans le code 3.8.1 : `TopPLogitsWarper` est commenté dans `_get_logits_processor`) | NEXUS applique lui-même pénalité → température → top-k → top-p sur les logits réels, dans l'ordre Hugging Face. Les filtres intégrés à la bibliothèque sont neutralisés pour éviter un double effet. Le tirage reste fait par la bibliothèque. Recette SEL-01 : aucun ID tiré hors du noyau sur 120 tirages. |
| Réglages | `repetition_penalty 1.15` et `no_repeat_ngram_size 3` codés en dur, invisibles | Tous visibles et réglables (⚙) : greedy ou échantillonnage, T, top-k, top-p, pénalité, tokens max. Valeurs par défaut : T 0,2, top-p 0,9 (recommandation SmolLM2), top-k 50, pénalité 1,1. |
| Cache K/V | Estimation FP16 « en phase », jamais mesurée | **Observé** : taille, forme et type des tenseurs `present.*` renvoyés par ONNX Runtime à chaque passage. La formule `2×B×L×Hkv×D×T×S` reste affichée comme estimation et comparée à l'observation. Le pack de test donne une égalité exacte (65 536 o). |
| Prefill / decode | Un seul débit = tokens / temps total | Chaque passage est observé dans le worker : phase, nombre de positions, positions déjà en cache, durée, forme des logits. Affichage séparé : délai au 1er token, débit prefill (positions/s), débit decode ((n−1) / temps depuis le 1er token), débit glissant 8 s. |
| Tokens du prompt | 12 IDs bruts, texte non templaté | Texte **réellement formaté** par le gabarit de conversation (message système implicite de SmolLM2 compris) et **tous** les tokens envoyés, lus dans le tenseur `input_ids` du premier passage, avec leur morceau de texte et les tokens spéciaux signalés. |
| Décodeur | Fragments de `TextStreamer` (découpés aux espaces) attribués au dernier ID | Fragment **exact** ajouté par chaque ID (décodage incrémental). Un token spécial ou un caractère multi-octets incomplet affiche « aucun caractère ». Le texte final est la concaténation des fragments (vérifié). |
| Contexte vs cache | Confondus | Distincts et chiffrés : contexte logique = prompt + générés ; cache = positions traitées (une de moins pendant la génération). Jauge double dans la cellule Contexte. |
| RAM | Barre de 3 grandeurs, IDs comptés 8 o « estimés » | Même échelle en octets, sans minimum artificiel : poids (fichier), K/V (observé), IDs (int64, estimé). Le cadre clair montre la capacité WASM observée ; l'écart n'est attribué à rien. Activations, RAM système : N.D. |
| Illustrations | Matrice et attention non étiquetées comme telles | Embedding, balayage des couches, masque d'attention et matrice 3×3 sont étiquetés **ILL**. Le masque d'attention utilise les vraies positions (prefill : N requêtes ; decode : 1 requête, K/V relus du cache). La matrice garde l'exemple vérifiable W·x. |
| Mémoire de conversation | Implicite | Option « Historique » : montre que la « mémoire » n'est que du texte renvoyé (le prompt passe de 83 à 160 IDs). Désactivée par défaut. |
| Fenêtres pédagogiques | Popups courtes | « ? Comprendre » (parcours en 9 étapes + ce qui ne se passe pas + références), inspecteur par étape (cliquer chaque zone). |

### Logique et fonctionnement

- **Arrêt coopératif** : ■ arrête la génération après le pas en cours **sans décharger le modèle** (`InterruptableStoppingCriteria` + une courte cession de la main avant chaque passage pour recevoir le message). Si le calcul ne répond pas en 5 s, repli sur l'ancien arrêt (worker terminé, modèle déchargé, message explicite).
- Une demande refusée (prompt vide, contexte + sortie > fenêtre) **ne décharge plus le modèle**.
- Une erreur de chargement libère le worker, rétablit les commandes et n'annonce aucune fausse session.
- Motif de fin affiché : EOS, limite, arrêt, arrêt forcé, refus.
- Chargement/déchargement depuis STOCKAGE (bouton direct + gestionnaire), conformément à la charte. Un pack incomplet affiche la liste exacte des fichiers manquants.
- Paquets animés déclenchés uniquement par des événements réels du worker (lecture de fichier, IDs du prompt, début de passage, ID choisi, fragment décodé), agrégés à haut débit, annulés à l'arrêt, au redimensionnement et au changement de vue.

### Rendu

- Feuille de style **réécrite** d'un seul tenant (≈ 200 règles), sans les ~320 lignes de surcharges et `!important` accumulées de la V0.28. Code JavaScript lisible ; le worker est une vraie fonction sérialisée, plus une chaîne échappée.
- Disposition de la charte conservée : stockage accolé à la RAM en haut, carte de calcul pleine largeur, entrée/sortie 50/50 en bas, tokenizer au-dessus du prompt, décodeur raccordé à la sortie, titres et compteurs incrustés dans les bordures, GPU en simple mention.
- Chaîne de calcul : entrée du passage → embedding → blocs ×L → tête/logits → sélection → **ID choisi** (aboutissement visuel en magenta), boucle de retour vers le contexte.

### Invariants conservés

Transformers.js 3.8.1, ONNX Runtime Web WASM, 1 thread, Worker créé depuis un Blob, runtime et poids servis depuis les `File` locaux par interception de `fetch`, accès réseau interdit dans le worker, mêmes noms de fichiers, **même disposition de dossier** (runtime et SmolLM2 135M à la racine, autres packs en sous-dossier), même catalogue, téléchargement par fichier avec progression, interruption et liens manuels. Aucune dépendance ajoutée.

## 2. Méthode de recette

- Navigateur : Chromium 158.0.8127.36 headless (Playwright), page ouverte en `file://`, viewport 1366×768 puis 1700×900 puis 900×800.
- Moteur : **réel** — le `transformers.min.js` et les fichiers `ort-wasm-simd-threaded.jsep.*` du paquet npm `@huggingface/transformers@3.8.1`, exécutés dans le Worker Blob de NEXUS.
- Modèle : **pack de test construit pour la recette**, aux mêmes noms de fichiers que SmolLM2 135M : décodeur causal miniature (2 couches, 4 têtes dont 2 K/V, d=64, vocabulaire BPE de 466 tokens, gabarit ChatML de SmolLM2) à **poids aléatoires**, écrit directement en ONNX. Sa cohérence cache/sans cache a été vérifiée sous ONNX Runtime Python (écart 5·10⁻⁶). Il produit du texte sans aucun sens : il sert à tester le mécanisme, pas la qualité. Un second pack (3 couches) sert au test de changement de modèle.
- Ce qui n'a pas pu être testé ici : Hugging Face est bloqué par le réseau de mon environnement, donc ni SmolLM2 ni le téléchargement réel.
- Script et générateur fournis dans `recette-0.30/` pour rejouer la recette.

## 3. Résultats

`*` = exécuté avec le pack de test, pas avec SmolLM2.

| ID | Environnement | Statut | Preuve ou motif |
|---|---|---|---|
| START-01 | Chromium, file://, 1366×768 | PASS | 0 erreur JS, aucune zone hors cadre, pas de défilement horizontal (capture 01) |
| START-02 | idem, sans dossier | PASS | ▶ et Charger désactivés ; consigne « Étape 1 : STOCKAGE → Gérer… » |
| NAV-01 | idem | PASS | Vue Téléchargement seule visible, retour Inférence avec tous les composants (capture 02) |
| DISK-01 | — | NON EXÉCUTÉ | `showDirectoryPicker` exige un geste et un dialogue système non automatisables ici. Le code de scan est repris de la V0.28 |
| DISK-02 | file://, import manuel | PASS | Sans ONNX : « Pack incomplet · manquant : model_q4.onnx », chargement bloqué ; import complémentaire → Charger actif |
| DISK-03 | — | BLOQUÉ | Hugging Face inaccessible depuis l'environnement de test |
| LOAD-01 | SmolLM2 135M | NON EXÉCUTÉ | Poids non disponibles ici |
| LOAD-01* | pack de test | PASS | Session prête en 0,7 s, config lue (2 couches, 2 têtes K/V), WASM observé 16,8 Mo, 0 requête réseau (capture 05) |
| LOAD-02* | pack de test n°2 sous l'identifiant smol360 | PASS | Après déchargement : config 3 couches, cache K/V observé sur 3 couches, génération OK. Pas de mélange |
| LOAD-03 | ONNX corrompu | PASS | « Failed to load model because protobuf parsing failed », phase ERREUR, aucune session, commandes rétablies (capture 03) |
| RUN-01* | pack de test | PASS | 89 IDs de prompt observés (gabarit inclus), 40 générés, fin « limite », texte = concaténation des fragments |
| RUN-02* | idem | PASS | Compteurs réinitialisés ; en greedy, l'ID de rang 1 est choisi à chaque pas et deux exécutions sont identiques |
| RUN-03* | idem | PASS | Stop au pas 160, fin au pas 160, **modèle conservé**, aucune sortie tardive (capture 09) |
| RUN-04 | idem | PASS | Prompt vide refusé ; 1 000 tokens demandés sur une fenêtre de 512 → refus explicite, session conservée |
| RAM-01 | idem | PASS | Après déchargement : poids « — », WASM « — N.D. » (pas 0) |
| RAM-02* | idem | PASS | K/V observé 65 536 o = formule FP32 avec T=128 ; à chaque pas decode, positions en cache = passé + 1 |
| FLOW-01* | idem | PASS | Inspecteur : 89 tokens = IDs du tenseur `input_ids`, texte templaté affiché (capture 08) |
| FLOW-02* | idem | PASS | 1 prefill de 89 positions (logits [1, 89, 466]) puis 39 passages decode d'un ID |
| FLOW-03 | idem | PASS | 0 paquet animé restant 800 ms après l'arrêt |
| SEL-01* | idem, T=1,5, top-k off, top-p=0,5 | PASS | Noyau moyen de 7 candidats sur 466 ; 18 % de la masse brute exclue ; aucun ID tiré hors du noyau (capture 13b) |
| HIST-01* | idem | PASS | Avec historique, le prompt passe de 83 à 160 IDs ; 5 balises de rôle dans le texte formaté |
| UI-01 | 1366×768 et 1700×900, en génération | PASS | Aucun débordement, chevauchement ni contenu coupé ; entrée/sortie 50/50 (captures 06, 10) |
| UI-02 | idem | PASS | 15 inspecteurs ouverts et fermés sans erreur (captures 12, 13) |
| UI-03 | 900×800 | PASS | Une colonne, sans défilement horizontal (capture 14) |
| OFF-01* | toute la recette | PASS (partiel) | 0 requête non locale émise. À rejouer avec SmolLM2, réseau coupé |
| — | Comparaison visuelle à la V0.28 | NON EXÉCUTÉ par Lo | Les captures sont jointes ; l'appréciation visuelle vous revient |

Vérifications techniques : syntaxe du script principal et du worker (`node --check`), 121 IDs HTML uniques, aucune référence DOM orpheline, 0 erreur console sur toute la recette hors scénario LOAD-03.

## 4. Recette à exécuter de votre côté (NON EXÉCUTÉE ici)

1. Ouvrir `nexus-v0.30.html` par double-clic dans Chrome ou Edge.
2. STOCKAGE → Gérer → Choisir le dossier (celui de la V0.28, inchangé) → Charger.
3. Lancer le prompt par défaut. À vérifier : texte anglais cohérent ; dans SÉLECTION, des probabilités plausibles ; KV observé ≈ formule FP32 (SmolLM2 135M : 30 couches, 3 têtes K/V, D=64, soit 46 080 o par position) ; si le type observé est `float16`, l'inspecteur le dira.
4. ■ pendant une génération : le modèle doit rester chargé. Si « arrêt forcé » apparaît, l'arrêt coopératif ne fonctionne pas avec ce modèle et le repli a joué : merci de me le signaler.
5. Décharger, puis charger le 360M s'il est dans le dossier (LOAD-02).
6. Réseau coupé (OFF-01).

## 5. Limites connues

- La qualité des réponses de SmolLM2 135M reste celle du modèle (petit, surtout anglais). NEXUS ne la corrige pas et le dit.
- Les autres packs du catalogue restent « non vérifiés ».
- La taille K/V observée est logique (tenseurs), pas l'allocation réelle ; la libération après la fin n'est pas observée.
- Le tirage n'est pas reproductible (pas de graine dans Transformers.js 3.8.1). Le mode greedy est déterministe.
- Le filtrage ignore les candidats de probabilité < 10⁻⁹ (masse négligeable) pour rester rapide sur 49 152 tokens.
- Le tri des candidats et le décodage incrémental ajoutent un peu de calcul par token ; à mesurer sur SmolLM2.
- Les performances mesurées avec le pack de test (≈ 85–190 tok/s) ne disent rien de celles de SmolLM2.

## 6. Dépendances et retour arrière

Aucune dépendance modifiée ni ajoutée. Les fichiers locaux existants sont réutilisés tels quels. Retour arrière : rouvrir `nexus-v0.28.html`, qui n'a pas été touché.

## 7. Fichiers

- `nexus-v0.30.html` — l'application.
- `rapport-nexus-v0.30.md` — ce document.
- `recette-0.30/captures/` — 15 captures de la recette.
- `recette-0.30/recette.js` — script Playwright (rejouable : `node recette.js` à côté d'un dossier `modelsdir/`).
- `recette-0.30/build_testpack.py` — générateur du pack de test (Python : `onnx`, `tokenizers`, `onnxruntime`).
