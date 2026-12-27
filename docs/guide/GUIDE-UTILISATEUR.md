# NEXUS 1.0 — Guide utilisateur

NEXUS est un laboratoire qui montre ce qui se passe **réellement** dans un petit modèle de langage exécuté sur votre ordinateur. C'est un seul fichier HTML, ouvert directement depuis le disque (`file://`), sans serveur et sans compte. Une fois les fichiers de modèles présents, tout fonctionne hors ligne.

Le même guide, plus court, est dans l'application : bouton **ⓘ** en haut à droite, onglet **Guide**.

## 1. Ce qu'il faut

- Un navigateur de la famille Chromium (Chrome, Edge). La recette a été faite avec Chrome ; les autres navigateurs ne sont pas testés.
- Un dossier sur votre disque pour les fichiers de modèles :

  | Élément | Fichiers | Taille |
  |---|---|---|
  | Moteur Transformers.js 3.8.1 | `transformers.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm` | ~ 22 Mo (OBS sur les fichiers 3.8.1) |
  | SmolLM2-135M-Instruct (q4) | `config.json`, `tokenizer.json`, `tokenizer_config.json`, `generation_config.json`, `onnx/model_q4.onnx` | affichée par la vue Téléchargement |
  | Encodeur MiniLM-L6 v2 ou E5-small (facultatif) | `config.json`, `tokenizer.json`, `tokenizer_config.json`, `onnx/model_quantized.onnx` (ou `model.onnx`) | MiniLM : 23 Mo en INT8, 90 Mo en FP32 ; E5-small : affichée par la vue Téléchargement |

- La vue **Téléchargement** récupère ces fichiers **une seule fois**, à votre demande, et contrôle leurs tailles exactes. C'est le seul moment où NEXUS utilise le réseau.

## 2. Lire les valeurs

Chaque valeur porte un statut (bouton **Contrat de mesure**) :

| Statut | Sens |
|---|---|
| **OBS** | observée : lue ou mesurée pendant l'exécution |
| **EST** | estimée : calculée à partir d'une formule, avec ses hypothèses |
| **ILL** | illustrative : schéma ou exemple, pas une donnée du modèle |
| **N.D.** | indisponible : le navigateur ou le moteur ne l'expose pas |

## 3. Parcours conseillés

### 3.1 Charger un modèle
1. Vue **Téléchargement** : choisir un dossier, télécharger SmolLM2. Ou vue **Inférence**, cadre STOCKAGE : *Gérer* → importer des fichiers déjà présents.
2. **Charger**. La carte du modèle affiche l'architecture lue dans `config.json` (couches, dimension, vocabulaire, fenêtre).

### 3.2 Une génération, pas à pas
1. Vue **Inférence** : écrire une demande, **▶ Générer** (ou Ctrl+Entrée).
2. Suivre les paquets : gabarit de conversation → tokenizer → prefill → boucle de decode → sélection → décodeur. Les animations suivent les événements réels du moteur.
3. **⌁ Mesures** : temps jusqu'au premier token découpé en segments, débit, mémoire WASM (OBS), cache K/V (EST).
4. **■ Arrêter** arrête proprement ; **⏵ Reprendre** continue exactement là où la génération s'est arrêtée (mêmes IDs).
5. **⚙** (ou la ligne sous la demande) : température, top-k, top-p, pénalité, longueur, **graine**. Même graine + mêmes paramètres + même modèle = même texte.
6. **⇄ Comparer** met deux runs côte à côte.

### 3.3 Du texte au vecteur
Vue **Embedding** : charger MiniLM ou E5, encoder des phrases, voir les IDs, le vecteur (384 dimensions) et la similarité cosinus.

### 3.4 Un index local
Vue **Index** : ajouter des fichiers texte (`.txt`, `.md`, `.csv`, `.json`, `.html`). NEXUS découpe, encode chaque passage et enregistre l'index dans le navigateur (IndexedDB). **⇣ Exporter** produit un fichier JSON réimportable. Exemple : dossier `corpus-rag`.

### 3.5 RAG
Vue **Inférence**, **● RAG**. Poser une question du corpus, puis une question hors corpus. NEXUS montre les passages classés, ceux qui entrent dans le budget de tokens (compté exactement), le prompt final et les sources. Le RAG ne supprime pas les erreurs du modèle.

### 3.6 Outils
1. Vue **Outils** : essayer la calculatrice (ou conversion d'unités, jours entre deux dates, statistiques de texte) à la main.
2. Chaque appel passe par six étapes visibles : proposition, analyse, validation du schéma, autorisation, exécution, réinjection.
3. **● Outils** en Inférence : le modèle peut proposer un appel. NEXUS n'exécute jamais de code produit par le modèle, seulement ses quatre fonctions locales.

### 3.7 Circuits
1. Vue **Circuits** : choisir un circuit (LLM seul, RAG, LLM + outils, RAG + outils, Deux passes, ou un exemple importé).
2. La vérification s'affiche avant tout calcul. Un composant grisé n'est pas prêt (modèle non chargé, index vide…).
3. **▶ Exécuter le circuit** ; les transferts typés s'animent. **↻ Rejouer la trace** rejoue sans recalculer. **⇣ Exporter la trace** exporte tout (configuration, environnement, événements, résultat).
4. **✎ JSON** pour créer ou modifier un circuit ; **⇡ Importer** pour charger un des exemples livrés (`exemples-circuits/`).

## 4. Vos données

Bouton **ⓘ → Données et mémoire** :
- moteurs chargés et bouton **⏏ Décharger** (libère la mémoire WASM) ;
- réglages enregistrés dans le navigateur, avec leur taille et un bouton **Effacer** chacun ;
- index (IndexedDB), avec l'occupation mesurée par le navigateur et **Vider l'index** ;
- **Tout effacer** (demande une confirmation).

Les fichiers de modèles restent dans votre dossier ; NEXUS ne les copie pas dans le navigateur. Aucune donnée n'est envoyée à l'extérieur.

## 5. Traçabilité

**ⓘ → Traçabilité** : version, empreintes SHA-256 des versions précédentes, modèles et index de la session, capacités du navigateur (OBS). **⇣ Exporter la fiche de traçabilité** produit un JSON à joindre à un compte rendu. L'empreinte du fichier 1.0 lui-même est dans `rapport-nexus-v1.0.md` et `TRACABILITE.md`.

## 6. En cas de problème

| Symptôme | Que faire |
|---|---|
| « Charger » reste grisé | Les 3 fichiers du moteur et les 5 fichiers du modèle doivent être présents (cadre STOCKAGE). |
| Le RAG est refusé | Charger l'encodeur qui a construit l'index, ou réindexer (vue Index). |
| Un circuit ne démarre pas | Lire la raison sous le circuit ; les composants grisés ne sont pas prêts. |
| Index disparu | Les données du navigateur ont été effacées ; réimporter l'export JSON. |
| Réponses incohérentes | Normal pour un modèle de 135 M de paramètres ; c'est le mécanisme qui est montré, pas une réponse fiable. |

### Embedding texte (NEXUS 7.0.2)

Dans **Connaissances → Embedding texte**, saisir un document, choisir le découpage par paragraphes (max. 24) et charger un encodeur local dans **Modèles et moteurs**. Le bouton Encoder calcule les vrais vecteurs, les tokens, la norme, les composantes, les temps de calcul et la similarité cosinus sur toutes les dimensions. L’ACP 2D ne représente qu’une partie de la variance et ne modifie aucun index ni document. Le laboratoire Vecteurs 3D reste séparé. Aucun résultat simulé.
