# NEXUS 1.0 — Documentation technique

## 1. Principes

- **Un seul fichier** `nexus-v1.0.html` : HTML, CSS et JavaScript, sans dépendance réseau. Ouvert en `file://`.
- **Moteur réel** : Transformers.js 3.8.1 et ONNX Runtime Web (WASM, CPU, 1 thread), chargés depuis les fichiers du dossier choisi par l'utilisateur (pas de CDN à l'exécution).
- **Contrat de vérité** : toute valeur affichée est OBS, EST, ILL ou N.D. Aucune donnée interne n'est inventée ; ce que le moteur n'expose pas est N.D.
- **Isolation** : le LLM et l'encodeur tournent chacun dans un Worker créé depuis un Blob. La page principale ne fait que l'affichage, l'orchestration et les outils.

## 2. Architecture

```
Page (thread principal)
 ├─ Vues : Inférence · Embedding · Index · Outils · Circuits · Téléchargement
 ├─ État : S (session LLM), R (run courant), E (encodeur), X (index), TL (outils), CIR (circuits)
 ├─ Worker LLM (Blob)      ← transformers.min.js + ORT WASM, SmolLM2 q4
 ├─ Worker encodeur (Blob) ← même moteur, MiniLM ou E5, pooling moyen + normalisation
 │    échanges par messages typés horodatés côté worker (ready, step, token, done, error, ram, …)
 └─ IndexedDB « nexus-index » : stores docs, chunks (index doc), meta
```

### 2.1 Génération (vue Inférence)
1. Gabarit de conversation du tokenizer (`apply_chat_template`), avec consigne système éventuelle (RAG, outils).
2. Tokenisation → IDs exacts envoyés au worker.
3. `model.generate` avec `do_sample: false` et un `logits_processor` NEXUS : pénalité, température, top-k, top-p (les filtres intégrés sont neutralisés, `top_p` étant ignoré par la 3.8.1), puis **tirage fait par NEXUS** : `u = H(graine, index du pas)` (hachage à compteur), choix de l'ID, logits réduits à cet ID. Résultat : un texte reproductible pour une graine donnée.
4. Le cache K/V est observé en enveloppant `model.forward` (tenseurs `present.*`, tableaux JS du worker, hors mémoire WASM → estimé).
5. Arrêt : `InterruptableStoppingCriteria` (le modèle reste chargé). Reprise : `generate` sur les IDs exacts (prompt + sortie), l'index de tirage continue.

### 2.2 Encodeur et index
- Encodeur : IDs → sortie du modèle → pooling moyen masqué → normalisation L2. Préfixes `query:`/`passage:` pour E5. Troncature faite par NEXUS (la 3.8.1 perd `[SEP]` à la troncature).
- Signature de l'encodeur (SHA du poids, dimension, préfixes, pooling, longueur) enregistrée avec l'index : un index n'est utilisé qu'avec le même encodeur.
- Découpage : phrases ou caractères, taille et chevauchement réglables. Export `nexus-index` v1 (textes, positions, vecteurs, signature).

### 2.3 RAG
Recherche cosinus exhaustive, top-k et seuil. Le worker LLM compose le prompt et compte **exactement** les tokens des passages avec le tokenizer du LLM, dans un budget ; la consigne système (outils compris) est comptée. Sources numérotées `[1]`, `[2]`… avec document et passage.

### 2.4 Outils
Protocole : consigne système en anglais listant les outils (`<tools>`), proposition du modèle sous forme de texte `<tool_call>{"name", "arguments"}</tool_call>`.

| Étape | Principe |
|---|---|
| Analyse | balise puis JSON ; arguments objet ou chaîne JSON |
| Validation | sous-ensemble de JSON Schema : type, required, additionalProperties false, enum, min/max, longueur, motif ; **aucune conversion implicite** |
| Autorisation | politique par outil : `auto`, `ask` (fenêtre), `off` (retiré de la consigne) |
| Exécution | fonctions locales déterministes : `calculator` (analyseur récursif écrit à la main, sans `eval`/`Function`, noms cherchés avec `Object.hasOwn`), `convert_units`, `days_between` (UTC), `text_stats` |
| Réinjection | message de rôle `tool` : `{"name","result"}` ou `{"name","error"}` ; nouveau run du LLM |
| Limite | nombre d'appels par question (1 à 5), contrôlée **avant** exécution |

### 2.5 Circuits
- Format `nexus-circuit` v1 : `nodes` (id, type, params), `links` (`"noeud.sortie" → "noeud.entrée"`), `limits` (maxSteps, maxLLM, maxTokens).
- Types de données : Texte, Vecteur, Passages, Prompt, Réponse ; seule conversion : Réponse → Texte.
- Composants : `entree`, `encodeur`, `recherche`, `prompt`, `llm`, `outils`, `gabarit`, `sortie`. Ports `?` facultatif, `*` plusieurs sources.
- Vérification statique (types, ports, entrées obligatoires, unicité, limites, cycles : toute boucle doit traverser `outils`) puis dynamique (moteurs prêts).
- Exécution : flux de données ; un composant s'exécute quand ses entrées reliées sont présentes ; chaque composant appelle le moteur réel (`startRun` pour le LLM avec `opt.circuit`).
- Trace `nexus-circuit-trace` : événements (début/fin de composant, flux avec résumé), configuration, environnement (`cirEnv`). La relecture ne rejoue que la trace.

### 2.6 Panneau À propos (1.0)
Guide, données (clés `nexus.*` du stockage local avec taille, IndexedDB avec `navigator.storage.estimate()`, déchargement, effacement), traçabilité (`HISTORY` : tailles et SHA-256 des versions livrées ; fiche `nexus-traceability` v1), limites connues.

## 3. Données persistantes

| Emplacement | Contenu | Effacement |
|---|---|---|
| `localStorage nexus.gen` | paramètres de génération | ⓘ → Données |
| `localStorage nexus.chunk` | découpage | idem |
| `localStorage nexus.rag` | réglages RAG | idem |
| `localStorage nexus.tools` | outils : activation, limite, politiques | idem |
| `localStorage nexus.circuits`, `nexus.circuit` | circuits personnels, sélection | idem |
| IndexedDB `nexus-index` | documents, passages, vecteurs, signature | vue Index ou ⓘ → Données |
| Dossier choisi (File System Access) | fichiers de modèles | jamais touché par l'effacement |

## 4. Formats d'échange

| Format | Produit par | Contenu |
|---|---|---|
| `nexus-index` v1 | Index → ⇣ Exporter | textes, positions, vecteurs, signature de l'encodeur, découpage |
| `nexus-tool-log` v1 | Outils → ⇣ Exporter le journal | appels, étapes, résultats, erreurs |
| `nexus-circuit` v1 | Circuits → ⇣ Exporter | configuration d'un circuit |
| `nexus-circuit-trace` v1 | Circuits → ⇣ Exporter la trace | configuration, environnement, événements, résultat |
| `nexus-traceability` v1 | ⓘ → Traçabilité | versions, session, environnement, stockage |

## 5. Construction et recette

- Chaque version est produite à partir de la précédente par un script Python (`buildXXX.py`) qui applique des remplacements exacts vérifiés, et insère les modules de `src/`. Les scripts sont dans les dossiers `recette-X.YZ/build/`.
- Recette : Playwright + Chrome, `file://`, vrais workers. Packs de test ONNX à poids aléatoires construits localement (`build_testpack.py`), encodeur MiniLM réel (poids FP32 publics). Chaque recette produit un journal `PASS / FAIL / NON EXÉCUTÉ / BLOQUÉ` au format 05-VALIDATION.
- Non-régression : chaque nouvelle version rejoue les recettes 0.33, 0.50, 0.60, 0.70, 0.71, 0.80, 0.90.
