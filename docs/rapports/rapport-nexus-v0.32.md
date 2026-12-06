# NEXUS 0.32 — animations événementielles et poids visibles

**Date : 4 décembre 2026 · Fichier : `nexus-v0.32.html` (126 117 octets) · SHA-256 : `ca50fbc9d615b4e65f32370440aaff6c0a687e5f379738761b6cc6e7c879d4a4`**
**Départ : `nexus-v0.31.html`, qui n'a pas été modifié. `nexus-v0.28.html` reste la base graphique figée.**

## Ce qui change

### 1. Une scène d'animation par événement réel
Avant, les paquets animés étaient décoratifs et rythmés par une horloge. En 0.32, chaque animation est déclenchée par un **événement réellement émis par le moteur**, et elle porte sa vraie charge utile :

| Événement | Ce qui est animé | Charge utile affichée |
|---|---|---|
| soumission | la demande part vers le gabarit | texte saisi |
| gabarit | le texte templaté (balises de rôle) | texte exact envoyé au tokenizer |
| IDs du prompt | les morceaux du prompt, révélés **dans l'ordre** de la tokenisation | morceau → ID |
| passage (prefill / decode) | balayage des couches, lecture des poids | N positions, positions déjà en cache, octets K/V observés |
| fin de passage | logits vers le sélecteur | dimensions des logits, durée mesurée |
| sélection | candidats filtrés | ID choisi, probabilité, rang |
| ID | l'ID revient en entrée (boucle) et part au décodeur | ID, fragment décodé exact |
| EOS | l'ID part **seulement** au décodeur, la boucle se grise | « aucun caractère », tampon « FIN · EOS choisi par le modèle » |
| fin | tampon sur la sortie | cause réelle : limite, arrêt demandé, EOS |

- **File ordonnée** : les événements sont joués dans l'ordre où le moteur les a émis.
- **Compactage honnête** : quand le moteur va plus vite que l'œil, les pas de decode en attente sont regroupés en une seule scène, avec le **compte exact**. Un bandeau l'indique : « animation : 38 pas regroupés (moteur plus rapide que l'œil) · compteurs exacts ». Aucun ID n'est perdu ni inventé.
- **Annulation** : un arrêt, un changement de vue ou une remise à zéro vide la file immédiatement. Plus aucun paquet ne traîne après la fin.
- **Relecture** : chaque pas enregistré peut être rejoué au ralenti (×2,6), depuis l'inspecteur de sélection ou le nouveau journal « ◷ Événements ». La relecture est étiquetée « ↻ RELECTURE du pas N · événements enregistrés, moteur inactif » pour qu'on ne la confonde pas avec un calcul en cours.

### 2. Les poids visibles dans leurs dépendances
- Pastilles **W** sur l'embedding, l'attention, le MLP et la tête de sortie. Pendant un passage, des paquets W partent vers ces blocs. Au prefill, l'embedding indique « W_emb · N lignes » : on lit une ligne de la table par ID.
- Le titre du MLP devient « MLP · W fixes × x » : les poids ne changent pas pendant l'inférence, seules les activations changent.
- Cellule Poids : taille du fichier **observée**, nombre de paramètres **estimé** à partir de config.json (familles llama / qwen2 / mistral ; sinon « non estimé »), bits par paramètre déduits.
- L'inspecteur des poids gagne un tableau des dépendances : quel bloc lit quelle matrice, à quel moment (prefill / decode), et sa forme d'après la config.

### 3. Corrections de mise en page
Grilles en `minmax(0,…)` pour supprimer des débordements horizontaux intermittents (1366 px, fin EOS). La barre d'état passe à la ligne sur écran étroit.

## Invariants conservés
- Moteur inchangé : Transformers.js 3.8.1, ONNX Runtime Web WASM, 1 thread, Worker Blob, fichiers locaux, file://, aucun réseau après acquisition.
- Contrat observé / estimé / illustratif / indisponible appliqué aux nouvelles valeurs : paramètres **estimés**, taille de fichier **observée**, durée des animations **illustrative** (elle ne reflète pas la vitesse réelle, signalé dans le bandeau).
- Sélecteur NEXUS (pénalité → T → top-k → top-p) et mesures prefill/decode identiques à la 0.30.
- Aucune dépendance ni arborescence modifiée.

## Recette

Chromium 158 (Playwright), page ouverte en **file://**, runtime 3.8.1 issu du paquet npm, **packs de test ONNX à poids aléatoires** portant les noms de fichiers de SmolLM2 (2 couches, 3 couches, et un pack biaisé vers EOS). Le texte généré n'a donc aucun sens, mais tout le chemin réel est exercé : chargement, tokenizer, gabarit, prefill, decode avec cache K/V, sélection, arrêt, EOS.

Résultat : **34 PASS / 0 FAIL** sur les scénarios exécutés.

| ID | Statut | Preuve |
|---|---|---|
| START-01 | PASS | file://, 1366×768, 0 erreur JS, titre « NEXUS · 0.32 » |
| START-02 | PASS | Sans dossier : ▶ et Charger désactivés, consigne étape 1 |
| NAV-01 | PASS | Vue acquisition seule, retour inférence intact |
| DISK-02 | PASS | Pack sans ONNX : « Pack incomplet · manquant : model_q4.onnx » |
| LOAD-03 | PASS | ONNX corrompu : « ● ERREUR », message ORT exact, Charger réactivé |
| LOAD-01* | PASS | Session prête en 0,82 s, config lue, 0 requête réseau |
| RUN-04 | PASS | Demande vide refusée ; dépassement de contexte refusé, session conservée |
| RUN-01* | PASS | 89 IDs de prompt, 40 générés, texte = concaténation des fragments |
| RAM-02 | PASS | KV observé 65 536 o = formule 2×1×L×Hkv×D×T×4 |
| FLOW-02 | PASS | 1 prefill de 89 positions puis 39 decodes d'1 ID |
| UI-01 (1366, génération) | PASS | Aucun débordement ni chevauchement |
| SEL-01 (top-k/top-p) | PASS | Probabilités renormalisées sur l'ensemble gardé |
| FLOW-01 | PASS | Inspecteur : 89 tokens = input_ids, texte templaté exact |
| RUN-02 | PASS | Compteurs réinitialisés ; greedy déterministe |
| SEL-01 (top-p appliqué) | PASS | 120 tirages, top-p 0,5 : aucun ID hors du noyau |
| HIST-01 | PASS | Historique : 83 puis 160 IDs, 5 balises de rôle |
| RUN-03 | PASS | Arrêt coopératif, modèle conservé, aucune sortie tardive |
| FLOW-03 | PASS | 0 paquet restant 800 ms après l'arrêt |
| UI-01 (1700×900) | PASS | Aucun débordement |
| UI-02 | PASS | 16 inspecteurs ouverts/fermés sans erreur |
| **WEIGHT-01** | PASS | Estimation : SmolLM2 135M → 134 515 008 ; Qwen2.5 0.5B → 494 032 768 ; architecture inconnue → non estimé |
| **ANIM-01 (ordre)** | PASS | 204 événements dans l'ordre soumission → gabarit → IDs → passage → fin → sélection → ID ; dernier = fin |
| **ANIM-02 (charges utiles)** | PASS | IDs du journal = IDs générés ; fragments = texte affiché ; octets K/V de chaque passage = formule |
| **ANIM-03 (agrégation)** | PASS | 40 IDs = 2 animés un par un + 38 regroupés ; aucun perdu ni ajouté |
| **WEIGHT-02** | PASS | Paquets W vers les 4 blocs ; « W_emb · N lignes » au prefill |
| **ANIM-04 (relecture)** | PASS | Pas 4 rejoué, étiqueté RELECTURE, moteur inactif, retour au dernier pas |
| **ANIM-05 (arrêt)** | PASS | File 0, paquets 0, tampon « FIN · arrêt demandé » |
| RAM-01 | PASS | Après déchargement, valeurs inconnues affichées « — », pas 0 |
| LOAD-02* | PASS | Second pack (3 couches) chargé, KV observé sur 3 couches |
| UI-01 (1366, fin EOS) | PASS | Aucun débordement |
| **ANIM-06 (EOS)** | PASS | EOS après 7 IDs : « aucun caractère » au décodeur, tampon EOS, boucle grisée |
| OFF-01* | PASS | 0 requête non locale pendant toute la recette |
| ERR | PASS | 0 erreur JS/console hors scénario volontaire |
| UI-03 (900 px) | PASS | Une colonne, pas de défilement horizontal |
| **Recette avec SmolLM2-135M-Instruct réel** | **NON EXÉCUTÉ** | Hugging Face et jsDelivr sont bloqués dans mon environnement. À confirmer de votre côté |
| Rendu sur votre navigateur et machine | NON EXÉCUTÉ | À confirmer de votre côté |

`*` = exécuté avec un pack de test à poids aléatoires, pas avec SmolLM2.

Captures : `recette-0.32/captures/` (16 prefill et poids, 17 fin d'animation, 18 relecture, 19 fin EOS, plus les vues générales). Script : `recette-0.32/recette032.js`. Générateur de packs : `recette-0.32/build_testpack.py` (variables `NL` = nombre de couches, `EOSBIAS` = biais sur EOS).

## Points à vérifier avec SmolLM2 réel
1. Le compactage doit se déclencher : à environ 10–25 tok/s sur CPU, la plupart des pas decode seront regroupés. C'est voulu, et le bandeau l'indique.
2. Le nombre de paramètres estimé doit afficher 134 515 008 et les bits par paramètre doivent être cohérents avec la taille du fichier q4.
3. L'ordre de révélation des morceaux du prompt doit suivre exactement l'inspecteur du tokenizer.

## Limites connues
- La durée des animations est **illustrative** : elle ne mesure rien. Les durées réelles sont dans les métriques et le journal.
- Le tableau des dépendances des poids donne les formes **d'après config.json**. Le fichier ONNX quantifié n'est pas inspecté matrice par matrice.
- L'item roadmap « 0.31 manifeste / intégrité » n'est pas fait : le numéro 0.31 a servi au correctif de téléchargement. Il reste à planifier (proposé en 0.33).

## Retour arrière
Rouvrir `nexus-v0.31.html` (ou `nexus-v0.30.html`, `nexus-v0.28.html`). Aucune dépendance ni aucun fichier local modifié.
