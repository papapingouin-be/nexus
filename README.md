# NEXUS

> **Démo en ligne** : [Ouvrir NEXUS 7.0.2](https://papapingouin-be.github.io/nexus/) · [Démo Qwen3 (test de chargement)](https://papapingouin-be.github.io/nexus/demo-qwen3/)
>
> Online demo: [Open NEXUS 7.0.2](https://papapingouin-be.github.io/nexus/) · [Qwen3 demo (loading test)](https://papapingouin-be.github.io/nexus/demo-qwen3/)


NEXUS est un laboratoire pédagogique local qui explique le fonctionnement d'un modèle de langage : tokens, transformer, attention, logits, échantillonnage, cache K/V, puis récupération de documents (RAG), outils et mémoires.

Le modèle s'exécute dans le navigateur (Transformers.js, ONNX/WASM). Aucun serveur ni compte n'est nécessaire.

## Captures de NEXUS 7.0.1

1. Page principale de NEXUS 7.0.1.

   ![Page principale de NEXUS 7.0.1](docs/medias/7.0/1-page-principale-nexus-7.0.png)

2. Vue Entraînement, telle que capturée avant son retrait de NEXUS 7.0.1.

   ![Vue Entraînement de NEXUS 7.0.1](docs/medias/7.0/2-nexus-7.0-entrainement.png)

3. Fichier NEXUS 7.0.1 ouvert en local.

   ![Fichier NEXUS 7.0.1 ouvert](docs/medias/7.0/3-fichier-nexus-7.0.png)

4. Atelier robot 1.0, fichier autonome ouvert depuis le lien de NEXUS.

   ![Atelier robot 1.0 ouvert](docs/medias/7.0/4-fichier-atelier-robot-1.0.png)

Captures prises à partir des fichiers publiés (Chromium, sans erreur de page).

## Principes

- **Local d'abord** : le modèle et les documents restent sur votre machine.
- **Mesures transparentes** : chaque valeur indique si elle est observée (OBS), estimée (EST), illustrative (ILL) ou non disponible (N.D.).
- **Rien de simulé** : une fonction non implémentée reste grisée, sans animation ni commande d'exécution.


## Utilisation

**Ouvrir NEXUS** : [télécharger NEXUS 7.0.2 au format HTML](https://raw.githubusercontent.com/papapingouin-be/nexus/main/dist/nexus-v7.0.2-scenarios.html), enregistrer le fichier, puis l'ouvrir dans un navigateur récent (Chrome, Edge ou Firefox). Vous pouvez aussi utiliser la [démo en ligne](https://papapingouin-be.github.io/nexus/). Tout se passe dans la page : aucun serveur, aucun compte.

**Modèles et moteurs** (groupe « Inférence ») : charger un modèle de texte. Le bouton **Bien choisir** ouvre une fenêtre de conseils : quel modèle, quel moteur, CPU ou GPU, et comment lire la RAM ou la VRAM.

**Agir › Avatar** : chat avec le modèle chargé. Le bouton « Charger la tête de test » affiche une tête 3D (GNM, Apache-2.0), et « Tester les déformations » en fait bouger quatre formes.
- **Pas encore faits** : la voix, le moteur vocal, la sortie audio, la synchronisation des lèvres sur un son réel et l'animation. Le guide de la vue indique l'état de chaque étape.

**[Parcours enseignant](docs/guide/PARCOURS-ENSEIGNANT.md)** — Dans **02 Connaissances → Mes cours**, essayer le cours de physique, rechercher des passages et explorer leur projection 3D sans modèle. Pour produire une réponse, charger un modèle de texte dans **Modèles et moteurs**.

**[Manuel de l’interface pour une IA](docs/guide/MANUEL-IA-INTERFACE.md)** — Navigation, commandes, prérequis, parcours et limites pour un assistant qui accompagne l’utilisateur.

- **01 Inférence** regroupe Modèles et moteurs, Exécution, Historique et Téléchargement.
- **02 Connaissances** regroupe Mes cours, Embedding texte, Embedding, Vecteurs 3D, SQL et Mémoire IA.
- **03 Agir** regroupe Outils, Avatar et Circuits.
- **04 Vérifier** regroupe Exercices et Scénarios.

## Arborescence

```
dist/        livrable généré : nexus-v7.0.2-scenarios.html (HTML unique, à ouvrir directement)
robot-lab/  Atelier robot 1.0 (source et build) ; son fichier autonome : dist/robot-lab-atelier-v1.0.html
docs/        page GitHub Pages : index.html (NEXUS 7.0.2) et demo-qwen3/ (démo)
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
python3 build/build.py                      # écrit le livrable dist de la version courante
python3 build/build.py docs/index.html       # régénère aussi la page locale
python3 build/build.py /tmp/nexus.html      # autre destination
```

Le build ne transforme rien : il remplace chaque ligne `@@include chemin` par le contenu exact du fichier. Pour vérifier qu'une modification n'a rien changé ailleurs, comparez deux sorties avec `cmp`.

## Comment tester

La recette du parcours enseignant fonctionne hors ligne avec Playwright et Chrome. Elle utilise les lecteurs PDF et OCR fournis, et des doubles pour les deux modèles.

```bash
node tests/recettes/6.1/parcours-enseignant.cjs
```

Les anciennes recettes de la version 4.1 attendent des chemins en arguments et des ressources externes placées sous `/root/`. Voir l’en-tête de chaque script.

```bash
node tests/recettes/4.1/recette40-v41.js  <base-3.12.html> dist/nexus-v4.1.html <dossier-sortie>
node tests/recettes/4.1/recette312-v41.js <base-3.12.html> dist/nexus-v4.1.html <dossier-sortie>
node tests/recettes/4.1/ui41.js           dist/nexus-v4.1.html <profil> <dossier-sortie>
```

Pour la recette avec E5 multilingue et SmolLM2 135M Q4, consulter le [guide enseignant](docs/guide/PARCOURS-ENSEIGNANT.md) et le [journal des versions](CHANGELOG.md).

## Limites

La recherche et la génération ont été testées avec E5 et SmolLM2 sur CPU. Les réponses peuvent être inexactes même avec le bon passage dans le contexte. Comparer les extraits avant utilisation en classe. La largeur mobile a été contrôlée dans Chrome sur ordinateur. Voir aussi les [limites connues](docs/guide/LIMITES-CONNUES.md).

## Licence

MIT. Voir `LICENSE`. Créditez le projet d'origine `papapingouin-be/nexus`.

### Embedding texte (NEXUS 7.0.2)

Dans **Connaissances → Embedding texte**, saisir un document, choisir le découpage par paragraphes (max. 24) et charger un encodeur local dans **Modèles et moteurs**. Le bouton Encoder calcule les vrais vecteurs, les tokens, la norme, les composantes, les temps de calcul et la similarité cosinus sur toutes les dimensions. L’ACP 2D ne représente qu’une partie de la variance et ne modifie aucun index ni document. Le laboratoire Vecteurs 3D reste séparé. Aucun résultat simulé.
