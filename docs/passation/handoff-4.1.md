# Passation NEXUS 4.1 : phases 2 à 7

Document de passation pour un nouveau fil. Il décrit l'état réel au 2026-12-06 (fin de la phase 1). Tout ce qui est écrit ici a été vérifié par des tests réellement exécutés, sauf mention contraire.

## 1. Référence à suivre

- Cahier de Lo : « NEXUS 4.1 — Architecture cognitive et développement des mémoires » (sections 1 à 21). Il est dans le message du fil d'origine ; le suivre section par section, en particulier §3 (moteur), §4 (stockage / mémoire / RAM), §5 (carte Mémoire IA), §6 (onglet Mémoire), §7 à §9 (épisodique, sémantique, procédurale), §10 (consolidation), §11 (IndexedDB), §12 (historique), §13 (Instructions), §14 (assembleur), §15 (capacités), §16 (flux), §17 (états), §18 (phases), §19 (expériences A à G), §20 (contraintes), §21 (livrables).
- Maquette validée : `nexus/maquette-4.1/` (statique, **non** moteur, ne pas la reprendre comme code).
- Rapport de la phase 1 : `nexus/rapport-nexus-v4.1.md`.

## 2. État exact de la phase 1

**Fichiers**
- Base fonctionnelle : `nexus/nexus-v4.0.html` (SHA-256 `bc3613a6…`), **non modifiée**, à conserver.
- Livrable phase 1 : `nexus/nexus-v4.1.html` (SHA-256 `6970aa3b…`, 1 114 349 o).
- Langues : `nexus/i18n-4.1/` (fr, en-GB).
- Build : `nexus/recette-4.1/build410.py` + `src410/` (`cockpit.js`, `style.css`, `i18n.json`).
- Tests : `recette-4.1/recette40-v41.js`, `recette312-v41.js`, `ui41.js`. Résultats bruts : `recette-4.1/resultats-finaux/`.
- Captures : `recette-4.1/captures/` (repos 1366, téléphone 390, run réel RAG et outils).

**Tests (sur le build final)**
| Suite | Résultat | Cause des échecs |
|---|---|---|
| recette40-v41 (collections, RAG, outils, migration, persistance) | 34 / 34 | — |
| recette312-v41 (CPU/GPU, encodeur) | 28 / 28 | Règle d'origine périmée, remplacée (voir §5) |
| recette34 (Inférence) | 50 / 61 | Identique à la 4.0 : P-01 (préférences, déjà en 4.0) ; R-02 et L-02 visent l'ancien bouton RAG global, retiré. |
| ui41 (affichage, anglais) | 29 / 36 | 6 échecs à 1000 px : en-tête de 1216 px, déjà en 4.0 (non corrigé). 1 faux positif : le mot « non » dans « NON-PARAMETRIC ». |

**Moteur** : les 70 identifiants de la carte CPU de la 4.0 sont présents dans la 4.1. Aucun manquant.

**Limites connues**
- Le LLM testé est un **pack de test à poids aléatoires** (`/root/tp`, construit par `recette-0.80/build/build_testpack.py`, NP=4096). Il ne valide pas SmolLM2. On valide le chemin (messages, injection, flux), pas la qualité des réponses.
- GPU : seulement SwiftShader (logiciel). Pas de GPU matériel.
- Téléphones réels : non testés, seulement l'émulation Chrome à 390 px.
- Encodeur : MiniLM-L6 v2 (anglais) seulement. E5 non testé.
- Explications des composants grisés : en français seulement, même en anglais.
- Le numéro affiché dans la page reste « 2.6 », comme depuis la 2.6.

## 3. Ce qui est validé et ce qui attend Lo

- **Validé par Lo** : la maquette 4.1 (disposition, classification, code couleur). Décisions : tokenizer dans la bande 2 (assemblage) ; instructions option B (profils, système composé, import MERLIN.md) ; rôle `tool` gardé et affiché comme convention NEXUS ; couleurs du tableau du cahier, sans cyan pour Contexte.
- **Attend la validation de Lo** : la phase 1 (point de contrôle livré le 2026-12-06 avec le rapport). Question posée : commencer la phase 2 ?
- Lo n'a pas renvoyé la seconde capture de référence. Ne pas la redemander sauf blocage.

## 4. Règles de Lo (à respecter strictement)

- **Ne pas reconstruire NEXUS.** Partir de la 4.0, appliquer la disposition, ajouter par phase.
- **Ne pas supprimer de fonction existante.** Conserver les onglets, les collections, les outils, la persistance.
- **Moteur conservé** : CPU/GPU, RAM/VRAM, barre d'occupation, allocation WASM, poids, K/V, contexte, activations, Input ID, embedding interne LLM, couches, attention, MLP, logits, probabilités brutes et filtrées, sampling, Chosen ID, boucle autorégressive, paquets animés, statistiques. Ne pas remplacer les matrices et graphiques par du texte.
- **Ne rien simuler.** Une fonction non implémentée reste grisée, sans animation, sans commande d'exécution. Un flux n'est animé que s'il correspond à un traitement réel.
- **Contrat OBS / EST / ILL / N.D.** : OBS = mesuré ; EST = estimé (formule ou config) ; ILL = illustratif, non mesuré ; N.D. = non accessible depuis le navigateur. Ne pas inventer de mesure. Ne pas additionner des mesures qui se recouvrent. Ne pas assimiler la taille d'un fichier ONNX à une occupation RAM.
- **Distinguer** embedding interne du LLM et encodeur documentaire RAG ; RAG (récupération) et stockage ; cache K/V (optimisation, pas une connaissance) ; mémoire persistante et historique de fenêtre.
- **Rôles de messages** : ne jamais inventer un rôle absent du gabarit SmolLM2 (system, user, assistant). Le rôle `tool` reste une convention NEXUS, à dire comme telle.
- **Tests** : ne jamais présenter un test avec pack de test comme validation de SmolLM2. Ne pas affaiblir un test ; si un test est périmé, le corriger et le dire dans le rapport.
- **Preuves** : pour chaque demande, « fait / non fait » avec preuve (capture, texte exact avant / après). Ne pas annoncer ce qui n'est pas prouvé.
- **Versions** : ne jamais écraser une version livrée. Chaque phase produit une nouvelle version (4.2, 4.3, …) ou un HTML daté ; garder les précédentes.

## 5. Pièges connus

1. Classe CSS `.dot` déjà utilisée : le module `cockpit.js` nomme sa fonction `cdot_`.
2. Une carte avec `overflow:auto` coupe son titre (le titre est en position absolue à −8 px). Ne pas mettre `overflow` sur les cartes.
3. `recette40.js` et `ui40.js` ciblent `#ragSk`, absent en 4.1 : utiliser les copies `-v41` (`#memBox`).
4. Assistant de démarrage : le drapeau `nexus.wizard.off` ne suffit pas toujours ; fermer les dialogues avec `document.querySelectorAll('dialog[open]')`.
5. Test CPU/GPU : la règle « pas de CPU → GPU dans la carte » était fausse (le mécanisme ②④ y figure depuis la 3.12). Elle est remplacée par une règle plus stricte dans `recette312-v41.js`. Ne pas la réaffaiblir.
6. Overlay « Échanges en cours » : il apparaît après les événements, il peut recouvrir une carte dans une capture faite juste après le chargement.
7. La recherche de chevauchements doit rogner les cadres au rectangle visible de la vue (la vue défile).
8. Traduction : les fragments dans `i18n.json` sont appliqués par le moteur de langues ; les compteurs dynamiques (« 1 collection(s) · 0 sélectionnée(s) ») passent par des fragments, pas par des clés exactes.
9. Textes d'aide des composants grisés (`NI_TIP` dans `cockpit.js`) : français seulement.
10. Le build repart toujours de `nexus-v4.0.html` ; les modifications de phase 1 sont dans `build410.py`. Pour une phase suivante, créer un nouveau build (par exemple `build420.py`) à partir de la dernière version livrée, en gardant le même principe de remplacements contrôlés (`rep`, `cut`, `delfn`).
11. Environnement conteneur non persistant : `/root/enc` (runtime Transformers.js 3.8.1, MiniLM ONNX), `/root/tp` (pack de test), `/root/t/tools` et `/root/t/d40` (pdf.js, PDF de test). Les reconstruire : `npm pack @huggingface/transformers@3.8.1` (dist), `build_testpack.py` avec `NP=4096`, MiniLM depuis `chroma-onnx-models.s3.amazonaws.com/all-MiniLM-L6-v2/onnx.tar.gz`.

## 6. Procédure pour lancer les recettes

Prérequis : Chrome (`/usr/bin/google-chrome`), Playwright (`/opt/node-tools/node_modules/playwright`), Node 22, Python 3 avec `onnx` et `tokenizers`.

```bash
# Build phase 1 (4.0 -> 4.1)
cd nexus/recette-4.1
python3 build410.py ../nexus-v4.0.html /tmp/nexus-v4.1.html ../i18n-4.0 /tmp/i18n-4.1

# Recette 4.0 adaptée (collections, RAG, outils, migration) : 34 tests
mkdir -p /tmp/r40 && node recette-4.1/recette40-v41.js ../nexus-v3.12.html /tmp/nexus-v4.1.html /tmp/r40

# CPU/GPU : 28 tests (GPU logiciel)
mkdir -p /tmp/r312 && node recette-4.1/recette312-v41.js ../nexus-v3.12.html /tmp/nexus-v4.1.html /tmp/r312

# Inférence : 61 tests (50 attendus, cf. §2)
mkdir -p /tmp/r34 && node ../recette-3.4/recette34.js /tmp/nexus-v4.1.html /tmp/r34   # chemin relatif à adapter

# Affichage : 36 tests (29 attendus, cf. §2)
mkdir -p /tmp/ui /tmp/prof && node recette-4.1/ui41.js /tmp/nexus-v4.1.html /tmp/prof /tmp/ui
```

Chaque suite affiche `PASS`/`FAIL` et un total. Les scripts écrivent leurs captures dans le dossier de sortie. Lancer les suites longues (recette40 et CPU/GPU, plusieurs minutes) en arrière-plan. Pour l'essai d'un bouton ou d'une popup : `dialog[open]` et `$('modal')`.

Pour un contrôle rapide de disposition : ouvrir le HTML à 1366 px, mesurer les cartes (`getBoundingClientRect`) et les identifiants du moteur (`#cpuBox [id]`, 70 attendus en 4.0 et 4.1).

## 7. Phases 2 à 7 : contenu et points de contrôle

Ordre de priorité demandé par Lo : instructions, profils, historique, puis mémoires épisodique, sémantique, procédurale. Consolidation (phase 7) en dernier.

**Phase 2 : Instructions** (cahier §13)
- Gestionnaire de profils : création, modification, suppression, sélection du profil actif.
- Import TXT et Markdown (MERLIN.md), export.
- Construction du prompt système final, dans **un seul** message `system`, sans nouveau rôle ; affichage du nombre de tokens.
- Activation et désactivation des catégories (identité, rôle, style, règles, objectifs, format).
- Inspection du prompt système réellement envoyé (texte exact).
- Les instructions sont séparées des contenus RAG : un passage récupéré ne modifie pas le message `system`.
- Few-shot : grisé.
- **Point de contrôle** : profil Merlin importé, prompt inspectable ; expérience A (§19) : génération avec et sans personnalité, contexte inspecté dans les deux cas.

**Phase 3 : Assembleur de contexte** (cahier §14)
- Barre segmentée par source, proportionnelle aux tokens réels (EST si estimé), couleurs des familles.
- Budget maximal, budget utilisé, réserve de génération, retenus et écartés, raisons.
- Inspection du contexte avant et après tokenisation.
- Historique actif : activer, désactiver, nouvelle conversation, consulter, supprimer, limiter (nombre de messages ou budget), choisir les messages transmis, mémoriser explicitement une conversation.
- **Point de contrôle** : expérience F (§19) : plusieurs ressources actives, sélection, provenance, tokens, écartés.

**Phase 4 : Mémoire épisodique** (cahier §7, §6, §11)
- Nouvel onglet **Mémoire** (menu : Inférence, Documents, Embedding, Mémoire, Outils, Circuits, Exercices, Téléchargement).
- Structure d'un épisode (§7.2) : identifiant, date, titre, description, contexte, participants, résultat, tags, provenance, référence à la conversation, mode d'acquisition, statut de validation.
- Stockage IndexedDB versionné, sans écraser les bases existantes ; migration et sauvegarde avant toute modification de schéma.
- Acquisition manuelle, création, modification, suppression ; chronologie ; recherche par date, texte, tags ; export et import.
- Récupération pendant l'inférence, à activer dans Inférence, seulement les épisodes réellement récupérés injectés.
- Les exemples de chronologie (§7.3) sont illustratifs : ne pas les afficher comme souvenirs réels.
- **Point de contrôle** : expérience C (§19) : enregistrer, fermer, recharger, retrouver l'épisode, comparer avec la mémoire désactivée.

**Phase 5 : Mémoire sémantique** (cahier §8, §11)
- Faits : sujet, information, catégorie, provenance (utilisateur, document, modèle proposé : distinguer), dates, statut, tags, référence à un épisode.
- Détection des doublons et des contradictions ; résolution explicite.
- Une réponse du LLM n'est jamais un fait vérifié automatiquement.
- **Point de contrôle** : expérience D (§19).

**Phase 6 : Mémoire procédurale** (cahier §9)
- Procédures : nom, objectif, conditions, prérequis, étapes ordonnées, résultat attendu, provenance, version, statut.
- Inspection graphique des étapes (représentation du §9.3).
- Une procédure est une connaissance descriptive, pas un outil exécutable.
- **Point de contrôle** : expérience E (§19).

**Phase 7 : Consolidation** (cahier §10)
- Chaîne : sélection, extraction, classification, validation humaine, puis stockage vers épisodique, sémantique ou procédurale.
- Modes : manuel (fonctionnel), assisté (le LLM propose, l'utilisateur valide), automatique (grisé tant que sa fiabilité n'est pas démontrée).
- Déterministe et validation humaine d'abord ; ne pas inventer de souvenirs pour compenser les limites du modèle.
- **Point de contrôle** : consolidation manuelle et assistée testées ; mode automatique toujours grisé.

**Transversal, à chaque phase** : expérience G (non-régression, §19) : chargement des modèles, inférence CPU/GPU, représentations du Transformer, embedding, extraction PDF et OCR, collections, RAG, outils, persistance, animations, comparaison des générations. Même modèle, même prompt, mêmes paramètres et même graine pour les comparaisons. Distinguer validation du mécanisme et qualité de la réponse.

## 8. Livrables attendus à la fin de chaque phase

- Nouveau HTML fonctionnel (version suivante, sans écraser la précédente).
- Rapport Markdown : ce qui est fait, ce qui ne l'est pas, tests exécutés et résultats, limites.
- Preuves : captures et textes exacts avant / après.
- Cartographie des composants et schéma des flux (à mettre à jour).
- Documentation des structures IndexedDB (versions, stores, index).
- Inventaire des fonctions implémentées et non implémentées.

Chaque point de contrôle est rapporté à Lo avec les tests réellement exécutés. Attendre sa validation avant la phase suivante.
