# Changelog

Format : une section par version livrée. Les HTML de chaque version sont dans `versions/html/`.

## 4.1 : réorganisation du dépôt et build HTML unique

- Dépôt réorganisé : `src/` (CSS, JS, gabarit), `build/`, `i18n/`, `tests/`, `docs/`, `versions/`, `samples/`, `outils/`, `dist/`.
- Décomposition de `nexus-v4.1.html` en 6 fichiers CSS et 26 fichiers JS, par section du code d'origine. La fusion par `build/build.py` reproduit le fichier 4.1 **octet pour octet** (SHA-256 `6970aa3b4d59ea0d284a4d974f718f3fa48ab5c7b1eee773569a4606b256ad01`).
- Ajout de `build/build.py` : fusion des sources en un HTML unique, sans transformation.
- Toutes les versions HTML de 0.12 à 4.1 conservées dans `versions/html/`. `nexus-v1.2.html` et ses documents déplacés depuis la racine.
- Fonctionnement de la 4.1 inchangé (phase 1 du cockpit : 3 bandes, 5 cartes).

### Tests exécutés pour cette version

| Suite | Résultat | Remarque |
|---|---|---|
| recette40-v41 (collections, RAG, outils, migration, persistance) | 34 / 34 | PDF de test de substitution (voir ci-dessous) |
| recette312-v41 (CPU/GPU, encodeur) | 28 / 28 | GPU logiciel uniquement |
| ui41 (affichage, anglais) | 29 / 36 | 6 échecs à 1000 px : en-tête de 1 216 px, déjà présent en 4.0 (non corrigé). 1 faux positif : « NON-PARAMETRIC » contient « non ». |

Le PDF utilisé par recette40 (`cours-electrotechnique.pdf`) n'est plus disponible dans le projet. Il a été remplacé par un PDF généré de 3 pages et environ 1 750 caractères, qui satisfait les mêmes contrôles. Les résultats de recette40 avec ce substitut ne sont donc pas strictement ceux de la base d'origine.
