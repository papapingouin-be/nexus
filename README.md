# NEXUS

> **Démo en ligne** : [Ouvrir NEXUS 6.0](https://papapingouin-be.github.io/nexus/) · [Démo Qwen3 (test de chargement)](https://papapingouin-be.github.io/nexus/demo-qwen3/)
>
> Online demo: [Open NEXUS 6.0](https://papapingouin-be.github.io/nexus/) · [Qwen3 demo (loading test)](https://papapingouin-be.github.io/nexus/demo-qwen3/)

![NEXUS 6.0 : Modèles et moteurs, du choix de la transformation jusqu'au CPU, au GPU, à la RAM et à la VRAM](docs/medias/nexus-6.0.png)

NEXUS est un laboratoire pédagogique local qui explique le fonctionnement d'un modèle de langage : tokens, transformer, attention, logits, échantillonnage, cache K/V, puis récupération de documents (RAG), outils et mémoires.

Le modèle s'exécute dans le navigateur (Transformers.js, ONNX/WASM). Aucun serveur ni compte n'est nécessaire.

![Interface de NEXUS 1.2 : une passe d'inférence, les logits et le choix du token suivant](docs/medias/NEXUS.png)

## Principes

- **Local d'abord** : le modèle et les documents restent sur votre machine.
- **Mesures transparentes** : chaque valeur indique si elle est observée (OBS), estimée (EST), illustrative (ILL) ou non disponible (N.D.).
- **Rien de simulé** : une fonction non implémentée reste grisée, sans animation ni commande d'exécution.

## Utilisation

Version livrable : `dist/nexus-v6.0-scenarios.html`. Ouvrez ce fichier unique dans un navigateur récent (Chromium ou Firefox récent), ou utilisez la [démo en ligne](https://papapingouin-be.github.io/nexus/). L'interface est en français.

Parcours en quatre étapes (en-tête) : **01 Inférence** (Modèles et moteurs, Exécution, Téléchargement), **02 Connaissances** (Documents, Embedding, Vecteurs, SQL, Mémoire IA), **03 Agir** (Outils, Circuits), **04 Vérifier** (Exercices, Scénarios). Les modèles se choisissent et se chargent à un seul endroit : *Modèles et moteurs*.

## Arborescence

```
dist/        livrable généré : nexus-v6.0-scenarios.html (HTML unique, à ouvrir directement)
docs/        page GitHub Pages : index.html (NEXUS 6.0) et demo-qwen3/ (démo)
src/         sources de la version courante, découpées par domaine
  index.html gabarit du document (lignes « @@include » remplacées au build)
  css/       feuilles de style, dans l'ordre de cascade
  js/        code, un fichier par section (coeur, packs, worker, rendu, embedding, documents, RAG, outils, circuits, cockpit 4.1…)
build/       build.py : fusion de src/ en un seul HTML
i18n/        traductions fr et en-GB (version 5.0)
tests/
  recettes/  recettes par version (scripts Playwright ou Node). 4.1 : recette40-v41.js, recette312-v41.js, ui41.js
  diagnostics/ page de diagnostic GPU
versions/
  html/      versions HTML livrées antérieures (0.12 à 4.1, 5.0) (aucune n'a été écrasée)
  i18n-1.2/  traductions de la version 1.2
docs/
  rapports/  rapports de recette par version
  guide/     guide utilisateur, documentation technique, limites connues, traçabilité
  passation/ notes de passation et plans de réorganisation
  maquettes/ maquettes statiques (non moteur)
  medias/    images, animations, manuel 1.1
samples/     corpus RAG et exemples de circuits
outils/      fichiers d'outils documentaires 3.7 (PDF, OCR) et sources du manuel 1.1
```

## Comment construire

Prérequis : Python 3.8 ou plus récent. Aucune dépendance.

```bash
python3 build/build.py                      # écrit dist/nexus-v4.1.html
python3 build/build.py /tmp/nexus.html      # autre destination
```

Le build ne transforme rien : il remplace chaque ligne `@@include chemin` par le contenu exact du fichier. Pour vérifier qu'une modification n'a rien changé ailleurs, comparez deux sorties avec `cmp`.

## Comment tester

Les recettes sont des scripts Node.js qui pilotent Chromium via Playwright. Elles attendent des chemins en arguments et des ressources externes (runtime Transformers.js 3.8.1, encodeur MiniLM-L6-v2, pack de test) placées sous `/root/` : voir l'en-tête de chaque script.

```bash
node tests/recettes/4.1/recette40-v41.js  <base-3.12.html> dist/nexus-v4.1.html <dossier-sortie>
node tests/recettes/4.1/recette312-v41.js <base-3.12.html> dist/nexus-v4.1.html <dossier-sortie>
node tests/recettes/4.1/ui41.js           dist/nexus-v4.1.html <profil> <dossier-sortie>
```

Résultats de la dernière exécution : voir `CHANGELOG.md`, section 4.1.

## Limites

Voir `docs/guide/LIMITES-CONNUES.md`. En bref : la génération avec SmolLM2 réel n'est pas validée par les recettes (elles utilisent un pack de test à poids aléatoires) ; le GPU testé est logiciel (SwiftShader) ; les téléphones réels ne sont pas testés.

## Licence

MIT. Voir `LICENSE`. Créditez le projet d'origine `papapingouin-be/nexus`.
