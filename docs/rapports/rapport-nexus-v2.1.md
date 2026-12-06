# NEXUS 2.1 : schéma GPU par blocs, guide d'activation, langues fr et en-GB

- Fichier : `nexus-v2.1.html`, 804 883 octets, SHA-256 `8e640fa2…`
- Langues : `i18n-2.1/fr.json` et `i18n-2.1/en-GB.json` (2 247 clés ; 23 clés ajoutées pour cette version, listées dans `NEXUS_LANG_ADDED["2.1"]`).
- Base : `nexus-v1.5.html` puis V2 (libellé 2). Les versions 1.1, 1.3, 1.4 et 1.5 ne sont plus maintenues et restent en l'état.

## Ce qui change

- **Bouton « Activer le GPU ? »** : guide pas à pas pour le réglage expérimental « Unsafe WebGPU » de Chrome. Une page web ne peut pas activer ce réglage elle-même. Le guide précise que le GPU utilisé est celui de Chrome sur l'appareil, et que le calcul logiciel (SwiftShader) n'est pas plus rapide que le CPU.
- **Mention de blocage** : si Chrome ne fournit aucun adaptateur, le message de repli donne la raison et renvoie à chrome://gpu (section Dawn, « Blocklisted »).
- **Schéma CPU / GPU** au-dessus du pipeline :
  - CPU : les tâches se suivent, une après l'autre (animation séquentielle).
  - GPU : un lot de tâches arrive dans une file, puis les blocs appliquent la même opération « × 2 » à leur propre morceau, en même temps (animation simultanée). Chaque bloc a une entrée et une sortie distinctes.
  - Le nombre de blocs est calculé à partir de la largeur disponible (de 2 sur téléphone à 6 sur bureau). Il est **illustratif** et n'est pas mesuré.
- Les animations sont désactivées si l'appareil demande moins de mouvement.
- Le pipeline du modèle reste identique pour le CPU et le GPU ; seul le lieu de calcul change.

## Langues

- Les 23 textes nouveaux (schéma, guide, mention de blocage) sont traduits en en-GB.
- Contrôle `check-static.js` : 0 texte resté en français hors exclusions motivées.
- La traduction anglaise n'a pas été relue par une personne.

## Tests (poste de bureau Chrome)

| Test | Résultat |
|---|---|
| Chargement, schéma à 6 blocs (bureau) et 2 blocs (téléphone 390 px) | Sans erreur |
| GPU avec `--enable-unsafe-webgpu` : chargement, arrêt, reprise, mesures, déchargement | Passe, zéro erreur, zéro requête réseau |
| Contrôle des textes sans clé | 0 restant |

Limites : SwiftShader sur bureau n'est pas un gain de vitesse. Le GPU Android n'est mesuré que par Lo, et seulement avec le réglage activé.

## Non testé

- Android (Chrome) avec le réglage activé : à valider par Lo.
- Safari iOS.
- Changement de langue en en-GB dans l'interface : vérifié par le contrôle des textes, pas à l'écran.
- SmolLM2 réel et GPU matériel : non testés (Hugging Face bloqué ici).
- Chevauchement du bloc MLP à 1366 px, déjà présent en 1.4 : non corrigé.
