# NEXUS 2.2 : assistant de démarrage (wizard)

- Fichier : `nexus-v2.2.html`, 821 767 octets, SHA-256 `b54ab7b4…`
- Langues : `i18n-2.2/fr.json` et `i18n-2.2/en-GB.json` (2 285 clés ; 38 ajoutées pour cette version).
- Base : `nexus-v2.1.html`. Les versions 1.1, 1.3, 1.4, 1.5, 2 et 2.1 restent en l'état.
- Corrige le libellé de version : la 2.1 affichait « NEXUS 3 » dans le titre et l'en-tête, et « 1.4 » dans le pied de page. La 2.2 affiche 2.2.

## Ce qui change

- **Schéma : seul le matériel réellement utilisé est affiché.** En mode CPU, le bloc GPU est masqué. En mode GPU, seul le bloc GPU est affiché, si Chrome fournit un adaptateur ; sinon, le repli CPU est affiché sans bloc GPU. Le CPU garde un rôle en mode GPU (il prépare les tâches et affiche le résultat), indiqué sous le schéma.

- **Assistant de démarrage** : ouvert automatiquement au premier lancement, et rouvert par le bouton « Assistant ». Sept étapes :
  1. Bienvenue (passable).
  2. Choisir le dossier des modèles, ou importer des fichiers (**obligatoire**).
  3. Charger le modèle de langue SmolLM2 et son tokenizer, par téléchargement ou import (**obligatoire** pour Inférence).
  4. Essayer le tokenizer : ouvre la vue Inférence (passable).
  5. Encodeur MiniLM pour le RAG (passable).
  6. Choisir le calcul : CPU, ou GPU avec le guide du réglage Chrome (passable).
  7. Fin, avec « Ne plus afficher au démarrage ».
- Chaque étape dit à quoi elle sert, et affiche son état et le message d'erreur exact. « Réessayer » relance l'action ; « Passer » est proposé pour les étapes facultatives. Un téléchargement interrompu reprend avec la fonction existante.
- L'assistant ne fait que piloter les fonctions existantes (dossier, téléchargement, chargement, encodeur, choix du calcul) : aucun nouveau moteur.

## Correction de répétition (mode GPU)

- Retiré : la légende « × 2 ↓ » répétée sous chaque bloc (la phrase « même instruction « × 2 » dans chaque bloc » suffit).
- Retiré : « n est illustratif, non mesuré » sous les blocs ; la note unique sous le schéma le dit une seule fois.
- Retiré : la seconde moitié de la note du pipeline (« seul le lieu de calcul change »).

## Tests (poste de bureau Chrome)

| Test | Résultat |
|---|---|
| Ouverture au démarrage, navigation, retour en arrière | Sans erreur |
| Choix CPU / GPU depuis l'assistant | Applique le choix |
| GPU avec `--enable-unsafe-webgpu` : chargement, arrêt, reprise, mesures, déchargement | Passe, zéro erreur, zéro requête réseau |
| Contrôle des textes sans clé (`check-static.js`) | 0 restant |

## Non testé

- Téléchargement réel de SmolLM2 et chargement réel : non testés ici (Hugging Face bloqué). Les boutons « Télécharger » et « Charger » n'ont été vus qu'à l'état désactivé.
- Android (Chrome) et Safari iOS, y compris le choix de dossier sur téléphone.
- Traduction anglaise : non relue par une personne.
- SmolLM2 réel et GPU matériel : non testés.
