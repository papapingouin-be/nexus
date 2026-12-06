# NEXUS 2 : schéma CPU / GPU par blocs, guide d'activation GPU

- Fichier : `nexus-v2.html`, 797 816 octets, SHA-256 `8a657087…`
- Base : `nexus-v1.5.html` (lui-même issu de la 1.4). Le libellé de version est passé de 1.5 à 2 sur la copie ; rien d'autre n'a changé.
- Les versions 1.1, 1.3, 1.4 et 1.5 ne sont plus maintenues et restent en l'état.

## Ce qui change par rapport à la 1.4

- **Bouton « Activer le GPU ? »** à côté du choix CPU/GPU. Il ouvre un guide pas à pas pour le réglage expérimental « Unsafe WebGPU » de Chrome (chrome://flags, Enabled, relancer Chrome). Une page web ne peut pas activer ce réglage elle-même. Le guide précise que le GPU utilisé est celui de Chrome sur l'appareil, et que le calcul logiciel (SwiftShader) n'est pas plus rapide que le CPU.
- **Mention de blocage** : si Chrome ne fournit aucun adaptateur, le message de repli donne la raison et renvoie à chrome://gpu (section Dawn, « Blocklisted »).
- **Schéma pédagogique CPU / GPU** au-dessus du pipeline :
  - CPU : les tâches se suivent, une après l'autre.
  - GPU : un lot de tâches arrive dans une file, est envoyé, puis trois blocs (bloc 1, bloc 2, bloc n) appliquent la même opération « × 2 » à leur propre morceau de données, en même temps. Chaque bloc a une entrée et une sortie distinctes. Le résultat revient ensuite.
  - Le nombre de blocs n est **illustratif** : il dépend de l'appareil et n'est pas mesuré. Aucune durée n'est mesurée dans le schéma.
- Le pipeline du modèle reste identique pour le CPU et le GPU ; seul le lieu de calcul change.

## Tests (poste de bureau Chrome)

| Test | Résultat |
|---|---|
| Chargement de la page, guide ouvert par le bouton | Sans erreur |
| Schéma et voie active | Voie GPU active avec le réglage, voie CPU sinon |
| GPU avec `--enable-unsafe-webgpu` : chargement, arrêt, reprise, mesures, déchargement | Passe sur la 1.5 (même moteur qu'ici), zéro erreur, zéro requête réseau |
| CPU (worker) | Même sortie que la 1.4, zéro erreur |

Limites : SwiftShader sur bureau n'est pas un gain de vitesse. Le GPU Android n'est mesuré que par Lo, et seulement avec le réglage activé.

## Non testé

- Android (Chrome) avec le réglage activé : à valider par Lo. Sans le réglage, Chrome bloque WebGPU sur son Samsung Xclipse 940 (chrome://gpu, section Dawn).
- Safari iOS.
- SmolLM2 réel et GPU matériel : non testés (Hugging Face bloqué ici).
- Chevauchement du bloc MLP à 1366 px, déjà présent en 1.4 : non corrigé.
