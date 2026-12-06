# NEXUS 3.5 : les 10 demandes, avec preuves

- nexus-v3.5.html : SHA-256 de6ec766249c84ab…, 872 790 octets (base : nexus-v3.4.html, non modifiée).
- i18n-3.5/fr.json et en-GB.json : identiques à la 3.4 (aucun texte nouveau à traduire).
- Preuves : recette-3.5/preuves/ (captures « avant-3.3-… » et « apres-3.5-… », textes exacts dans textes.json), produites par recette-3.5/preuves.js.
- Contrôles : recette-3.5/resultats.txt, 66/66 réussis (bureau 1366, 1700 et 900 px ; téléphone émulé 390 et 360 px ; anglais). Aucune erreur JavaScript, aucun chevauchement de cadres.

Textes relevés sur ordinateur (1366 px), sans modèle chargé, dans la V3.3 (avant) et la V3.5 (après).

| # | Demande | État | Avant (3.3), texte exact | Après (3.5), texte exact | Capture |
|---|---|---|---|---|---|
| 1 | Générer non bloqué par « RAG impossible » | **Fait** | RAG actif à l'ouverture : oui. Générer : refusé. « RAG impossible : aucun encodeur chargé (vue Embedding). Désactiver le RAG ou compléter la chaîne. » | RAG actif à l'ouverture : non. S'il est activé sans encodeur, la génération part (message « run » envoyé au moteur). « RAG ignoré : aucun encodeur chargé (vue Embedding). Génération sans documents. » | 01-barre-apres-generer |
| 2 | Un seul contrôle CPU / GPU | **Fait** | 2 contrôles : liste « CPU / GPU » et bouton « Activer le GPU ? » | 1 contrôle : liste « CPU / GPU ». L'aide GPU reste dans l'Assistant. | 02-04-preferences |
| 3 | SmolLM2, EN RAM, Runtime 3.8.1, complet dans Préférences | **Fait** | Stockage : « ▸ SmolLM2 135M · Q4 / absent / Runtime 3.8.1 / 0/3 ». Préférences : seulement « Transformer · 3.8.1 ». | Préférences : « MODÈLE / Charger / Gérer / ▸ SmolLM2 135M · Q4 / absent / Runtime 3.8.1 / 0/3 ». Modèle en mémoire : « Décharger / Gérer / ▸ SmolLM2 135M · Q4 / EN RAM / Runtime 3.8.1 / 0/3 ». Stockage et RAM : plus aucune mention de SmolLM2 ni de Runtime. | 03-preferences-en-ram, 08-stockage |
| 4 | Préférences plus étroites, disposition revue | **Fait** | 205 px, 9 éléments en vrac | 150 px. Groupes : MODÈLE (Charger, Gérer, état du modèle et du runtime, Téléchargement), CALCUL (CPU / GPU), Outils, puis Pref et Assistant. Doublon « Transformer · 3.8.1 » retiré. | 02-04-preferences, tel390-preferences |
| 5 | « lecture / session prête » remplacée par un overlay | **Fait** | Colonne présente : « lecture / hors session » | Colonne absente. Overlay « ÉCHANGES EN COURS / session prête / … / Explain how a relay works in three simpl… · txt in → TOKENIZER / … » pendant les échanges. Il disparaît 4 s après le dernier. | 05-ligne-haute, 05-overlay |
| 6 | Parcours pédagogique masqué | **Fait** | Visible : « Parcours pédagogique : ordre du code, rythme non mesuré, copies déduites de la configuration du runtime. » et « 1 · CPU prépare le mot… » | Absent de la vue principale, en CPU comme avec GPU choisi | 06-09-carte-cpu, 06-09-carte-gpu-choisi |
| 7 | Barre d'actions en bas de colonne, sans chevauchement | **Fait** | Dans la zone qui défile, à y = 1165 px, donc sous le bas visible (878 px) : invisible à l'ouverture | Sous la zone principale (y = 838 px = bas de la zone), toujours visible, hors de la zone qui défile. Au téléphone : en fin de colonne. | 07-ecran-ouverture, tel390-fin |
| 8 | Stockage HDD / SSD / USB / RAMDISK | **Fait** | 4 lignes de texte, 149 px de haut : « ▱ HDD / taille et vitesse : non accessible depuis le navigateur » (idem SSD, USB, RAMDISK) | 4 petites icônes sur une ligne, 70 px de haut avec la légende : « HDD N.D. », « SSD N.D. », « USB N.D. », « RAMDISK N.D. ». Légende : « HDD · SSD · USB · RAMDISK : taille et vitesse : non accessible depuis le navigateur ». Infobulle de chaque icône : « taille et vitesse : non accessible depuis le navigateur ». IndexedDB garde sa taille réelle (« 73,73 Ko utilisés sur 10,74 Go »). | 08-stockage |
| 9 | Bloc « CPU · mémoire RAM » retiré | **Fait** (déjà retiré en 3.3, vérifié) | « ▦ CPU · mémoire RAM » absent | Absent, en CPU comme avec GPU choisi | 06-09-carte-cpu |
| 10 | Index · RAG en colonnes, grisé | **Fait** (déjà en 3.3, vérifié) | 2 colonnes, 13 lignes, 10 grisées, 3 barrées « non implémenté » | 2 colonnes, 13 lignes, 11 grisées (l'état « activé » n'est plus allumé à l'ouverture), 3 barrées : « fichiers locaux (HDD/SSD/USB) : non implémenté », « base vectorielle externe : non implémenté », « extraction PDF / OCR : non implémenté » | 10-index-rag |

## Non vérifié
- Modèle réellement chargé (SmolLM2) et texte généré : pas de modèle ici. Pour le point 1, le moteur est simulé. L'état « EN RAM » est produit par le même code d'affichage, avec un modèle déclaré en mémoire.
- « complet » : il s'affiche sur la même ligne que « absent » quand les fichiers sont présents. Il n'est pas capturé, faute de fichiers du modèle ici.
- Android (Chrome) et iOS (Safari) réels : seulement l'émulation de Chrome (390 et 360 px).
- GPU matériel.

## Remarques
- Au téléphone, le cadre Stockage n'occupe que la moitié de la largeur (déjà le cas en 3.3, non modifié).
- Le numéro affiché dans la page reste « 2.6 » (jamais mis à jour depuis la 2.6).
