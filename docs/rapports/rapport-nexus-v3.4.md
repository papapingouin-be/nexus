# NEXUS 3.4

- nexus-v3.4.html : SHA-256 2ac62a92bb0a71f5…, 870 164 octets (base : nexus-v3.3.html, non modifiée).
- i18n-3.4/fr.json et en-GB.json : 9 clés ajoutées (NEXUS_LANG_ADDED « 3.4 »).
- recette-3.4/ : script de construction (build34.py), recette (recette34.js), résultats, captures.

## Fait
1. **Barre d'actions** (Arrêter, Reprendre, Effacer, Comparer, GPU, Événements, Architecture, Mesures) : au bureau, elle est posée sous la colonne principale, hors de la zone qui défile. Elle est donc toujours visible et ne recouvre aucun cadre. Au téléphone (≤ 640 px), elle reste à la fin de la colonne, dans le flux, comme en 3.3 (bouton ⋯ inchangé).
2. **« lecture / session prête »** : la colonne entre Stockage et Index · RAG est retirée. Elle est remplacée par un overlay « ÉCHANGES EN COURS », en bas à droite, juste au-dessus de la barre. Il affiche les 6 derniers échanges réels (transferts animés et lignes du journal) avec l'état de session. Il apparaît pendant le chargement et la génération, puis disparaît 4 s après le dernier échange. Il ne capte pas les clics.
3. **Préférences** : 150 px au lieu de 205 px au bureau, une colonne, tous les réglages dans le même cadre. Téléphone inchangé.
4. **Avertissement RAG** : le RAG est désactivé à chaque ouverture (les autres réglages RAG restent mémorisés). Si le RAG est activé sans encodeur ou sans index, « Générer » n'est plus bloqué : la génération part sans documents, avec une seule ligne « RAG ignoré : … Génération sans documents. » La comparaison avec / sans RAG reste bloquée tant que la chaîne est incomplète (comme avant).
- Correction liée au chevauchement : au téléphone, « ▶ Générer » recouvrait la ligne des paramètres (⚙ tirage…). Il reste maintenant dans la zone de saisie.

## Vérifié (Chrome headless, sans modèle) : 61/61
- Bureau 1366, 1700 et 900 px ; téléphone émulé 390 et 360 px ; anglais (en-GB).
- Aucune erreur JavaScript ; aucun chevauchement de cadres à l'ouverture et en fin de colonne ; barre sous txt in / txt out.
- Overlay : caché sans échange, visible avec des échanges, ne couvre pas la barre, disparaît après 4 s ; textes en anglais.
- RAG : désactivé à l'ouverture même s'il était activé avant ; RAG incomplet → génération envoyée au worker (worker factice) avec l'avertissement sur une ligne, en français et en anglais.
- Téléphone 390 px : positions des cadres identiques à la 3.3.

## Non vérifié
- Modèle réellement chargé (SmolLM2) et texte réellement généré : pas de modèle ici. L'overlay a été testé avec des événements simulés.
- Android (Chrome) et iOS (Safari) réels : seulement l'émulation de Chrome.
- GPU matériel.

## Remarque (non modifié)
- Au téléphone, le cadre Stockage n'occupe qu'une moitié de la largeur (déjà le cas en 3.3).
