# Rapport — module Scénarios NEXUS 4.2

## Réalisé

- Module d’interface ajouté dans `src/js/27-scenarios.js`, chargé par une ligne `@@include` de `src/index.html`.
- Le module lit les identifiants DOM et agit sur l’interface réelle : ouvrir un onglet de même origine, choisir une option, saisir du texte, cliquer, attendre un état, lire le texte exact, vérifier l’égalité ou la présence.
- Un échec arrête la suite. Chaque étape reçoit le statut `fait`, `échec` ou `non exécuté`; la preuve contient les textes avant/après et la cause d’échec.
- Le fichier de preuve JSON est téléchargé avec l’horodatage, la version `VERSION`, l’agent navigateur et le SHA-256 du HTML de l’onglet contrôlé.
- Exemple : `docs/scenarios/prise-en-main.json`.
- Recette Playwright : `tests/scenarios/replay-scenario.js`. Elle importe un pack de test local, charge réellement le modèle et rejoue l’exemple en bloquant les requêtes vers les hôtes externes.
- Le build lit le fichier racine `VERSION` et injecte sa valeur dans la constante d’affichage et dans la preuve. La page autonome n’a donc pas besoin d’accéder au système de fichiers.
- Livrable produit par `python3 build/build.py dist/nexus-v4.2-scenarios.html`.

## Non réalisé / limites de cette exécution

- La recette n’a pas pu être rejouée ici : aucun dossier `/root/tp` ni `/root/enc/rt` n’est présent dans l’environnement. Elle attend le pack de test dans `/root/tp` et le runtime dans `/root/enc/rt`, conformément aux recettes historiques du dépôt.
- Le navigateur Playwright et le pack de test ne sont pas inclus dans le dépôt; aucun téléchargement n’est effectué.
- L’onglet contrôlé doit rester sur la même origine et le même protocole que NEXUS. Les pages externes sont refusées afin de garder l’exécution locale et inspectable.

## Construction

Commande utilisée :

```bash
python3 build/build.py dist/nexus-v4.2-scenarios.html
node tests/scenarios/replay-scenario.js dist/nexus-v4.2-scenarios.html /root/tp docs/scenarios/prise-en-main.json docs/scenarios/preuves /root/enc/rt
```
