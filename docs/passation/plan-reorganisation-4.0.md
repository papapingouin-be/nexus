# NEXUS : plan de réorganisation (Documents, Embedding, Inférence)

Base analysée : `nexus-v3.12.html` (974 753 o, SHA 7eead1a6…). **Aucune modification n'a été faite.** Ce plan attend la validation de Lo.
Version cible proposée : **NEXUS 4.0** (nouveau fichier `nexus-v4.0.html`, la 3.12 reste intacte).

---

## 0. Constats sur le HTML actuel (ce qui conditionne le plan)

| Constat | Où | Conséquence |
|---|---|---|
| Base vectorielle unique `nexus-index` v1 : magasins `docs` (id = SHA-256 du texte), `chunks` (index `doc`), `meta` (signature d'encodeur, découpage). Pas de notion de collection. | `indexedDB.open('nexus-index', 1)` | Migration v1 → v2 nécessaire, sans perte. |
| Les documents de l'onglet Documents (`DOCS`) sont **en mémoire seulement** : perdus au rechargement. | `DOCS`, `docAdd`, `renderDocs` | Il faut une bibliothèque documentaire persistante. |
| L'onglet Documents a un bouton « ⇢ Indexer pour le RAG » (ajouté en 3.10). | `indexForRag`, badge « ◆ indexé » | Contraire au cahier (Documents ne vectorise pas) : le bouton part dans Embedding. Le badge reste, en lecture seule. |
| La carte INDEX · RAG d'Inférence (`#ragSk`) a un seul interrupteur `#ragToggle` et des lignes `#ragRows`. | `ragRetrieve`, `searchIndex`, `openRag` | Remplacée par la carte RESSOURCES DU MODÈLE (arbre de collections). |
| `#ragBar` est masqué (`display:none!important` depuis 3.3) mais `fly()` vise encore `'ragBar'` : **les animations RAG partent aujourd'hui vers un élément invisible.** | 14 appels `fly(` | Les nouveaux flux RAG et Outils auront leurs propres cibles visibles. |
| Outils : 4 outils locaux réels (`calculator`, `convert_units`, `days_between`, `text_stats`), politique par outil `auto / ask / off` dans `nexus.tools`, interrupteur global `#toolToggle`. | `TOOLS`, `enabledTools()`, `DEFAULT_TOOLCFG` | La politique existante sert directement aux cases à cocher (off = décoché). Rien n'est un vrai serveur MCP. |
| Onglets actuels : Inférence, Documents, Embedding, Index, Outils, Circuits, Exercices, Téléchargement. | `data-mode` | Index disparaîtra du menu **en dernier**. |

---

## 1. Nouveau plan d'onglets

**Inférence · Documents · Embedding · Outils · Circuits · Exercices · Téléchargement**, avec **Index** gardé pendant la transition.

1. **Étape A (livraison 4.0)** : Index reste dans le menu, marqué « Index (ancien) ». Toutes ses fonctions existent aussi dans Embedding.
2. **Étape B (après la validation de Lo)** : Index sort du menu. Son code reste dans le fichier, sans entrée de menu, pendant une version, pour pouvoir revenir en arrière.

Outils reste l'atelier des outils (catalogue, règles, pipeline). Le choix des outils proposés au LLM se fait dans Inférence.

---

## 2. Disposition des cartes

### 2.1 Inférence

La carte **INDEX · RAG** est remplacée par **RESSOURCES DU MODÈLE**. Le reste de l'onglet ne bouge pas : modèle, CPU/GPU, génération, barre d'actions et overlay des échanges restent la référence visuelle.

```
┌ RESSOURCES DU MODÈLE ─────────────────────────────────┐
│ ◈ CONNAISSANCES · RAG                    [i]          │
│   ▸ ☑ Électrotechnique   3 doc · 41 pass. · 41 vec ⓘ  │
│   ▸ ☐ Par défaut         2 doc · 12 pass. · 12 vec ⓘ  │
│   encodeur requis : MiniLM-L6 (384, f32) ● chargé     │
│ ⚙ OUTILS · SIMULATION MCP                [i]          │
│   ☑ calculator  ☑ convert_units  ☐ days_between  …  ⓘ │
│ ── flux RAG ──  question→encodeur→vecteur→collections │
│                 →classement→passages→contexte         │
│ ── flux OUTILS ─ LLM→proposition→autorisation→outil   │
│                 →résultat→contexte                    │
└───────────────────────────────────────────────────────┘
```

- **Arbre des collections.** Il est lu automatiquement dans la base vectorielle à l'ouverture et à chaque changement, y compris quand une collection est créée dans Embedding. On peut cocher 0, 1 ou plusieurs collections. Le bouton ⓘ ouvre une fenêtre avec les documents, les passages et un extrait, l'encodeur, la taille et la date. Une collection dont l'encodeur ne correspond pas à l'encodeur chargé est affichée « incompatible » et ne peut pas être cochée.
- **Outils.** Chaque outil a sa case : décocher correspond à la politique `off`, et une case cochée garde la règle `auto` ou `ask` choisie dans Outils. Le bouton ⓘ ouvre une fenêtre avec la fonction, le schéma d'entrée, la règle d'autorisation et l'historique d'exécution (derniers arguments et résultats, gardés en mémoire pour la session). Le titre dit « SIMULATION MCP » : ce sont des fonctions JavaScript locales, pas un serveur MCP.
- **Deux synoptiques séparés.** Chaque étape s'allume seulement quand elle a vraiment lieu, au moment réel. Si aucune collection n'est cochée, le flux RAG reste gris avec « aucune recherche ». Si aucun outil n'est coché, le flux Outils reste gris avec « aucun outil proposé ».
- Les passages injectés restent consultables : la fenêtre RAG actuelle (`openRag`) et `#srcLine` sous la réponse sont conservés.
- **Téléphone (≤ 640 px) :** l'arbre et les synoptiques sont repliables, et les fenêtres s'ouvrent en plein écran.

### 2.2 Documents (produit seulement du texte)

1. **SOURCES.** Petites icônes : texte collé, TXT/MD, JSON, HTML, PDF, image (OCR), PDF scanné (OCR), puis DOCX, bureautique (ODT/XLSX) et web en pointillés « non implémenté ». Ces trois derniers ne sont pas cliquables, et une légende distingue les deux états.
2. **TRAITEMENT.** Synoptique des branches réelles : PDF texte → pdf.js ; page de PDF sans texte → OCR ; image → OCR ; HTML → DOMParser ; TXT/JSON → lecture directe ; toutes les branches → TEXTE. Seule la branche réellement prise s'allume. La progression vient de la vraie boucle (page k/n), et les erreurs sont affichées sur la branche. **Un PDF texte ne passe pas par l'OCR**, et c'est déjà vrai dans `pdfExtract` (OCR seulement sur les pages sans texte).
3. **BIBLIOTHÈQUE DE TEXTES** (persistante). Chaque document a un identifiant, une source, un format, un état, une provenance (outil réellement utilisé, pages, OCR oui ou non), des métadonnées et le texte. Actions : voir, modifier, exporter (.txt et .json), supprimer, retraiter. Une marque « ◆ indexé dans : Électrotechnique » s'affiche en lecture seule. Aucun choix de collection ici.

### 2.3 Embedding (atelier fusionné avec Index)

La disposition suit le chemin d'un vecteur, de gauche à droite et de haut en bas.

```
[MODE  ○ Expérimentation  ● Production]
SOURCE ─▶ ENCODEUR ─▶ DÉCOUPAGE ─▶ MOTEUR DE VECTORISATION ─▶ INDEXATION ─▶ DESTINATION
                                 └▶ (Expérimentation) SIMILARITÉ · INSPECTION
```

- **SOURCE.** La bibliothèque de Documents avec sélection multiple, l'aperçu du texte, la marque « déjà indexé (collection) » et la saisie directe d'un texte (l'actuel `EMB_SRC`).
- **ENCODEUR.** Ce qui existe en 3.11 et 3.12 : modèle, poids, CPU/GPU (`encDevPref`), adaptateur et mécanisme GPU (`#eGpuMech`).
- **DÉCOUPAGE.** C'est `chunkText` et `chunkCfg` repris de l'Index. La carte montre la méthode (phrases ou fixe), la taille avec son unité réelle (**caractères**, puisque `chunkText` compte en caractères), le chevauchement, le nombre de passages et le passage courant. Une **bande graphique** représente le document découpé, avec les zones de chevauchement hachurées et le passage en cours en surbrillance.
- **MOTEUR DE VECTORISATION.** Le chemin de la 3.11 : tokenizer → encodeur → tenseurs → pooling → normalisation → vecteur. La carte affiche la dimension, le type (f32), le temps réel par étape et la **RAM** mesurée quand le navigateur la donne. **La VRAM est marquée N.D.** : aucune API du navigateur ne la donne. Pendant l'indexation, les passages défilent avec un compteur réel k/n.
- **INDEXATION.** Ce qui est réellement écrit pour chaque passage : texte, vecteur et métadonnées (document, position, collection, encodeur).
- **DESTINATION.** Arbre de la base vectorielle. On y choisit une collection existante ou on en crée une. Gestion : créer, renommer, supprimer (avec confirmation), déplacer un document vers une autre collection, importer ou exporter une collection en JSON, réindexer. Pour chaque collection : documents, passages, vecteurs, taille en octets et encodeur. **L'encodeur est vérifié avant tout ajout** : si la signature diffère, l'ajout est refusé avec la raison, et la réindexation est proposée.
- **Modes**
  - **Expérimentation** : rien n'est écrit. On garde la similarité cosinus, l'inspection des vecteurs et la recherche d'essai, qui vient de l'Index (`xQuery`, `xResults`).
  - **Production** : écriture dans la collection choisie. Cela généralise la destination « Index · RAG » de la 3.10.
- **Téléphone :** les cartes s'empilent dans le même ordre ; l'arbre et la bande de découpage défilent dans leur cadre.

---

## 3. Flux

### 3.1 Entre onglets

```
Documents ──texte──▶ BIBLIOTHÈQUE (IndexedDB nexus-library)
                            │ visible automatiquement
                            ▼
                       Embedding ──Production──▶ BASE VECTORIELLE (IndexedDB nexus-index v2)
                                                    │ collections, lues automatiquement
                                                    ▼
                                               Inférence (cases cochées → RAG)
Outils (atelier) ──politique par outil──▶ Inférence (cases cochées → proposition au LLM)
```

Un canal `BroadcastChannel('nexus')` plus un événement interne préviennent les autres onglets quand une bibliothèque change. Cela marche aussi entre deux fenêtres.

### 3.2 Dans Inférence : RAG et Outils restent distincts

- **RAG**, avant la génération et seulement si au moins une collection est cochée. La question passe par l'encodeur (rôle requête) et devient un vecteur. Ce vecteur est cherché **dans les seules collections cochées** (`searchIndex` filtré par collection). Les passages sont classés, le seuil est appliqué, et les passages retenus sont injectés dans le contexte.
- **Outils**, pendant la génération et seulement si au moins un outil est coché. Seuls les outils cochés sont décrits au modèle. Le modèle propose un appel, puis viennent la validation et l'autorisation (`auto`, ou `ask` avec confirmation), l'exécution locale, le résultat, et la réinjection dans le contexte.
- **Aucune ressource** : génération normale, comme aujourd'hui.

---

## 4. Fonctions : conserver, déplacer, adapter

| Existant | Décision |
|---|---|
| `extractFile`, `pdfExtract`, `ocrImage`, outils pdf.js / Tesseract (3.7) | **Conserver** tels quels. |
| `DOCS`, `docAdd`, `docRun`, `docRemove`, `renderDocs` | **Adapter** : lecture et écriture dans la bibliothèque persistante ; ajout des actions modifier, exporter et retraiter. |
| Bouton « ⇢ Indexer pour le RAG » (Documents) | **Retirer de Documents.** L'indexation se fait dans Embedding, en Production. |
| `chunkText`, `chunkCfg`, `DEFAULT_CHUNK` (Index) | **Déplacer** dans la carte DÉCOUPAGE d'Embedding (même code, même clé `nexus.chunk`). |
| `indexDocs`, `indexForRag` | **Adapter** : paramètre `collection` et vérification de l'encodeur de la collection. |
| `idxCompat`, `sameSig` | **Adapter** : vérification par collection (aujourd'hui elle porte sur toute la base). |
| `searchIndex`, `ragRetrieve` | **Adapter** : filtre sur les collections cochées. |
| `ragBlocker`, `idxBlocker` | **Adapter** : « aucune collection active » n'est plus un blocage, c'est le cas normal sans RAG. |
| Export, import, réindexation, effacement (`xExport`, `xImportIdx`, `xReindex`, `xClear`) | **Déplacer** dans DESTINATION, en version par collection. |
| Recherche d'essai (`xQuery`, `xSearch`, `xResults`), vue des passages (`xPass`) | **Déplacer** dans Embedding, mode Expérimentation. |
| `#ragSk`, `#ragToggle`, `#ragRows`, `#idxFlow` | **Remplacer** par RESSOURCES DU MODÈLE. `openRag` et `#srcLine` sont conservés. |
| `fly('ragBar')` (cible masquée) | **Corriger** : chaque flux vise sa propre cible visible. |
| `TOOLS`, `toolCfg.policy`, `enabledTools()` | **Conserver**. Les cases d'Inférence écrivent la même politique. `#toolToggle` devient « au moins un outil coché ». |
| Onglet Outils (catalogue, règles, pipeline) | **Conserver.** |
| Encodeur 3.11 et 3.12 (`E.dev`, `#ePath`, `#eGpuMech`) | **Conserver.** |
| Onglet Index | **Garder** jusqu'à la validation de Lo, puis le sortir du menu. |

---

## 5. IndexedDB

### 5.1 Bibliothèque documentaire (nouvelle base `nexus-library`, v1)

Magasin `texts` (clé `id`, identifiant unique `doc-<horodatage>-<aléa>`). Chaque enregistrement contient :

- `name`, `format`, `source` (fichier, collé ou saisi) ;
- `text` ;
- `sha` (SHA-256 du texte normalisé, le même calcul que l'index) ;
- `state` ;
- `prov` (outil réel, pages, OCR oui ou non, durée) ;
- `meta` (taille, caractères, mots) ;
- `created`, `updated`.

C'est une base séparée, donc aucun risque pour l'index existant.

### 5.2 Base vectorielle (`nexus-index` passe de v1 à v2, sans perte)

- Nouveau magasin **`collections`** (clé `id`) : `name`, `encoder` (signature), `chunk` (configuration), `created`, `updated`.
- Nouveaux champs **`collection`** sur `docs` et `chunks`, avec un index `collection` sur chaque magasin.
- La clé des `docs` devient `collection + ':' + sha`. Le même texte peut ainsi exister dans deux collections.
- **Migration, faite une fois dans `onupgradeneeded`** :
  1. créer la collection **« Par défaut »** avec la signature d'encodeur actuelle (lue dans `meta`) ;
  2. recopier chaque doc et chaque passage existant avec `collection = 'default'` ;
  3. ne rien supprimer avant que la copie soit complète. La transaction de mise à niveau est atomique : si une étape échoue, la base reste en v1.
- Avant la migration, un **export de sauvegarde JSON** de la v1 est proposé, dans le format d'export actuel.

### 5.3 Règle de suppression

Supprimer un document de la **bibliothèque** ne touche **pas** à la base vectorielle : ses passages et vecteurs restent dans leurs collections, et leur provenance indique « source supprimée ». Pour retirer une connaissance, il faut passer explicitement par DESTINATION (supprimer un document d'une collection, ou la collection entière, avec confirmation).

---

## 6. Recette prévue après validation

Le parcours complet est testé avec Playwright, avec le vrai encodeur MiniLM et le vrai pdf.js :

1. PDF importé dans Documents et texte extrait.
2. Texte présent automatiquement dans Embedding.
3. Collection « Électrotechnique » créée, document vectorisé et indexé dedans.
4. Collection présente automatiquement dans Inférence.
5. Collection cochée, question posée, passages injectés observés.
6. Collection décochée : absente de la recherche.
7. Outils cochés et décochés un par un : un outil décoché n'est pas décrit au modèle.
8. Rechargement : bibliothèque, collections et choix toujours présents.

S'y ajoutent les contrôles suivants :

- **Migration** : une base v1 réelle de la 3.12 est remplie, puis ouverte en 4.0. Le test vérifie que tout se retrouve dans « Par défaut » avec les mêmes comptes et les mêmes vecteurs.
- **Suppression** : supprimer un document de la bibliothèque laisse ses passages dans la collection.
- **Non-régression** : Inférence 66/66, Documents, encodeur 3.11 et 3.12.
- **Contrôles habituels** : pas d'erreur JS ; pas de chevauchement au bureau, sur téléphone (390 px) et en anglais ; preuves avant et après.

## 7. Limites annoncées dès maintenant

- **Génération réelle avec RAG ou outils non testable ici.** SmolLM2 n'est pas téléchargeable depuis cet environnement (Hugging Face est bloqué). Les étapes 5 et 7 seront prouvées jusqu'au contexte réellement envoyé au modèle, avec un modèle de test local. La réponse d'un vrai modèle reste à vérifier chez Lo.
- **GPU simulé ici** : seul l'adaptateur logiciel SwiftShader est disponible. Un GPU matériel, Android et iOS ne sont pas vérifiés.
- **VRAM : N.D.**
- **DOCX, bureautique et web** : affichés « non implémenté », sauf demande contraire.
- **« Simulation MCP »** : ce sont des outils locaux en JavaScript, pas un serveur MCP.
