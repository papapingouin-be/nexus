# NEXUS 1.2 — Interface multilingue (français, anglais britannique) : recette

**Fichier : `nexus-v1.2.html` (767 691 octets) · SHA-256 : `2750fb6608fb654499619a8f735f093d9b74f68cd407046e84383f80c1c2c4d0`**
**Départ : `nexus-v1.1.html`, non modifié. Moteurs, calculs, mesures et exports inchangés.**

## En bref

Modification légère, comme demandé : l'interface parle français ou anglais.

- **« uk » = anglais britannique (en-GB)**, d'après ton choix. Deux langues livrées : `fr` (référence) et `en-GB`.
- **Sélecteur de langue** dans la barre du bas, à côté de « LOCAL · NEXUS 1.2 » : `FR · Français`, `EN-GB · English (UK)`, et `⇡ …` pour importer un autre fichier de langue. Le choix est gardé dans le navigateur (`nexus.lang`). Je l'ai mis en bas : l'en-tête de la 1.1 était déjà plein à 1366 px, et l'y ajouter repoussait les boutons sur deux lignes.
- **Fichiers de langue** : `i18n-1.2/fr.json` et `i18n-1.2/en-GB.json`, au format `nexus-lang` v1. Ils ont **2 207 clés** chacun (`ui.<texte français simplifié>`). Les deux sont aussi intégrés au HTML, qui reste un fichier unique utilisable en `file://`.
- **Français strictement identique à la 1.1**. En français, la couche de traduction est éteinte : le texte des 6 vues et des fenêtres est le même mot pour mot. Seule la ligne « Langues » s'ajoute dans ⓘ → Limites.
- **Ce qui n'est jamais traduit** : les sorties et entrées des modèles, les textes saisis, les documents et passages, les tokens, le JSON, les journaux techniques, les noms et descriptions des circuits et exercices personnels, ainsi que les **valeurs de mesure** (la virgule décimale française est gardée : `45,57 kB`). Les **noms des tests de recette** ne sont pas traduits non plus. Les **exports** (JSON) ont le même contenu dans les deux langues, à l'horodatage près. Les consignes envoyées à SmolLM2 étaient déjà en anglais et n'ont pas changé.
- En anglais, seules les unités et la typographie sont adaptées : `o/Ko/Mo/Go` → `B/kB/MB/GB`, `n°` → `no.`, « » → “ ”, sans espace avant `: ; ! ?`.

### Comment ça marche

Le code de NEXUS écrit toujours en français. Quand une autre langue est choisie, chaque texte affiché est remplacé au moment où il apparaît, avant d'être dessiné à l'écran (MutationObserver). Au retour au français, le texte d'origine est rétabli à l'identique. La traduction se fait en trois temps :

1. correspondance exacte avec une clé ;
2. sinon, remplacement des morceaux connus pour les textes composés (`Run n°` + 12 + `terminé`) ;
3. une garde laisse intactes les phrases qui ne sont pas de l'interface, par exemple une consigne saisie en français.

Les zones de données sont déclarées une fois pour toutes (`I18N.zones`).

### Ajouter une langue

1. Copier `en-GB.json`, changer `lang` (ex. `uk` pour l'ukrainien, `de`) et `name`, puis traduire les valeurs. Garder les clés et le repère `{}`.
2. Dans NEXUS, sélecteur → `⇡ …` → choisir le fichier.

NEXUS refuse un fichier incomplet en donnant la raison (clé manquante ou inconnue, `{}` perdu, mauvais format). Un fichier accepté est gardé dans le navigateur (`nexus.langpack`). On l'efface depuis ⓘ → Données.

## Recette 1.2 (langues)

Chrome (Playwright), `file://`, hors ligne, vrais workers. LLM = **pack de test à poids aléatoires** (fenêtre 4096), encodeur = **MiniLM-L6 v2 réel**, corpus `corpus-rag`. Les attentes du script portent sur l'état de l'application, jamais sur un texte affiché.

| ID | Statut | Preuve |
|---|---|---|
| L-01 français identique à la 1.1 | PASS | 6 vues au repos et 5 fenêtres (⚙, Comprendre, Contrat, ⓘ Guide, ⓘ Limites) comparées texte à texte avec la 1.1 : 0 différence inattendue (seule la ligne « Langues » des limites diffère) ; démarrage en `fr`, 0 erreur |
| L-02 fichiers de langue complets | PASS | `fr.json` et `en-GB.json` identiques aux langues intégrées ; 2 207 / 2 207 clés ; 0 manquante, 0 inconnue, 0 vide, 0 `{}` perdu |
| L-03 choix et persistance | PASS | Bascule en 46 ms ; `<html lang="en-GB">` ; « ▶ Generate » ; langue conservée après rechargement |
| L-04 parcours complet en anglais | PASS | 6 vues ; LLM chargé, génération, 15 inspecteurs, 4 étages, 4 onglets ⓘ ; MiniLM, calcul, 3 inspecteurs ; index de 3 documents, recherche, journal ; RAG avec sources et comparaison ; appel d'outil ; circuit exécuté, nœuds, relecture ; 17 fiches d'exercices, 3 exécutés. **33 917 textes examinés, 0 resté en français hors zones de données, 0 texte d'interface non reconnu** |
| L-05 données et exports non traduits | PASS | Même consigne, graine 4242, en fr puis en en-GB : 112 IDs de consigne, 24 IDs produits et texte identiques ; export du journal d'outils identique avant et après la bascule (0 chaîne d'interface anglaise) |
| L-06 retour au français | PASS | `nexus.lang` effacé, `<html lang="fr">` ; page passée par l'anglais puis revenue au français = page neuve, 6 vues, 0 différence |
| L-07 import d'un fichier de langue | PASS | Clé manquante + clé inconnue → refusé avec les deux motifs ; JSON coupé → refusé ; autre format → refusé ; fichier valide (`eo`, essai) → accepté, conservé après rechargement, effacé par « oublier » ; 2 nouvelles lignes dans ⓘ → Données |
| L-08 surcoût en anglais | OBSERVÉ | Décodage, médiane de 3 runs de 64 tokens : de −12 % à +11 % selon les passages (fr 107,5 contre en-GB 94,3 tok/s au dernier). L'écart change de signe d'un passage à l'autre : **aucun surcoût n'est établi** |
| L-UI mise en page en anglais | PASS | 6 vues à 1366, 1700 et 900 px : aucun débordement, aucun bouton tronqué, sélecteur visible |
| OFF-01 / ERR | PASS | 0 requête non locale, 0 erreur console |

**Contrôles statiques** (`check-static.js`, `check-harvest.js`) :
- tous les textes français du code (3 431 uniques) ont une clé, sauf 13 exclus avec leur motif dans `i18n-exclusions.json` (exemple de phrase à encoder, références « et al. », etc.) ;
- 76 147 textes réellement affichés pendant la non-régression ont été rejoués hors ligne en anglais : ce qui reste en français, ce sont des données (noms de circuits importés, citations, tokens, sorties du pack de test).

**Défauts trouvés par cette recette et corrigés avant livraison** :
1. une consigne française saisie était traduite à moitié dans l'animation (« en » → « in ») : une garde la laisse maintenant telle quelle ;
2. les indications des champs de saisie (« Votre réponse ») restaient en français ;
3. le sélecteur, placé d'abord dans l'en-tête, le faisait passer sur deux lignes : il est maintenant dans la barre du bas.

## Non-régression (sur le HTML livré, en français)

| Recette | Résultat |
|---|---|
| 0.33 (socle) | 45 / 45 |
| 0.50 | 19 / 19 |
| 0.60 | 21 / 21 |
| 0.70 (`recette070-v11`, titre selon la version) | 21 / 21 |
| 0.71 | 16 / 16 |
| 0.80 | 18 / 18 |
| 0.90 | 18 / 18 |
| 1.0 (adaptée : 12 versions, 13 limites) | 12 / 12 |
| 1.1 (adaptée : 12 versions) | 17 PASS / 0 FAIL / 2 NON EXÉCUTÉ (comme en 1.1) |

Note : IDX-08 de la recette 0.60 lit le message d'import avant qu'il soit affiché. Quand la machine est chargée, il échoue aussi sur la 1.1 (contrôle fait). Une copie qui attend le message, `recette060-attente.js`, donne 21 / 21.

## Non exécuté

| Élément | Motif |
|---|---|
| Parcours avec SmolLM2-135M réel (et E5) | Hugging Face inaccessible depuis l'environnement de recette |
| GPU matériel | Aucun GPU ici (inchangé depuis la 1.1) |
| Relecture de l'anglais par un anglophone | Traduction faite par moi, vérifiée par les contrôles ci-dessus mais pas relue par une personne |

## Limites connues

- Les valeurs gardent le format français (virgule décimale, espace des milliers) : ce sont des mesures, je n'y ai pas touché.
- Un texte d'interface ajouté plus tard sans clé resterait affiché en français. `check-static.js` le détecte.
- L'en-tête passe déjà sur deux lignes à 1366 px après un run en 1.1, en français comme en anglais. Ce n'est pas nouveau.

## Retour arrière

Rouvrir `nexus-v1.1.html`. La 1.2 ajoute deux clés de stockage (`nexus.lang`, `nexus.langpack`), listées dans ⓘ → Données, où on peut les effacer.

## Fichiers

- `nexus-v1.2.html`
- `i18n-1.2/fr.json`, `i18n-1.2/en-GB.json` : fichiers de langue
- `recette-1.2/` :
  - `build/` : `build120.py` (1.1 → 1.2) et `src/` (couche de langue) ;
  - `i18n/` : extraction des textes, traductions `tr/*.tsv`, construction des fichiers de langue, contrôles, exclusions ;
  - `recette120.js` ;
  - recettes adaptées et `nr120.sh` ;
  - `logs/` ;
  - `shots120/` : captures en anglais.
