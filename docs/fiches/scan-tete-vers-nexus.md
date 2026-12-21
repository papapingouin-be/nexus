# Fiche technique : convertir un scan de tête en fichiers utilisables par NEXUS

Fiche destinée à une IA (ou une personne) qui doit préparer un scan de tête pour NEXUS.
Elle décrit ce que NEXUS lit réellement, d'après le code de `src/js/` (version 6.5 et suivantes),
puis les étapes de conversion, les vérifications et les limites.

## 0. Deux cas possibles : d'abord clarifier

| Cas | Ce que c'est | Ce que NEXUS peut en faire |
|---|---|---|
| **A. Scan 3D d'une tête** (photogrammétrie, scanner 3D, capture au smartphone) | Un maillage 3D, souvent OBJ, PLY, STL ou une série de photos | Une tête personnalisée dans l'onglet **Avatar**, si le fichier final est un **GLB** avec des déformations `jawOpen` et `vowel_AA` |
| **B. Examen médical** (CT, IRM, format DICOM ou NIfTI) | Une série de coupes volumiques | **Rien directement.** NEXUS ne lit ni DICOM ni NIfTI. Il faut d'abord extraire une surface 3D (voir section 4) |

Le cas B contient des données de santé. Voir la section 4 avant toute manipulation.

## 1. Ce que NEXUS lit (vérifié dans le dépôt)

- **Tête 3D personnalisée** : `src/index.html` (champ `avHeadFile`, `accept=".glb,model/gltf-binary"`) et
  `src/js/52-avatar-voix-6-9.js`. Seul le format **GLB** (glTF binaire) est accepté.
- **Chargement** : `src/js/51-avatar-gnm-6-5.js`, fonction `avgLoad`. Le chargeur utilise `GLTFLoader` avec le
  décodeur **meshopt** uniquement. Un GLB compressé avec **Draco** ne se charge pas.
- **Déformations** : le GLB doit contenir au moins un maillage avec des `morphTargets`. Sinon NEXUS affiche
  « aucun maillage à déformations dans le GLB ».
  - La bouche ne bouge que si le GLB contient les formes `jawOpen` et `vowel_AA`.
  - Les formes `vowel_EE` et `vowel_OO` sont utilisées par le test, et leur absence est silencieuse.
  - Les noms sont sensibles à la casse et doivent être exacts.
- **Échelle** : la caméra est à 1,1 m de l'origine et regarde le point (0 ; 0,24 ; 0). Le modèle doit donc être
  en **mètres**, avec une tête d'environ 0,30 à 0,35 m de haut (repère de la tête de test : y de 0,066 à 0,407 m).
- **Orientation** : la caméra est sur l'axe **+Z**. Le visage doit donc regarder vers **+Z** et l'axe haut
  doit être **+Y** (convention glTF).
- **Images** : NEXUS n'utilise les images (`png`, `jpg`, `jpeg`, `webp`, `bmp`, voir `src/js/17-outils-documentaires.js`)
  que pour la reconnaissance de texte (OCR). Une image ne produit pas de tête 3D.
- **Autres formats 3D** (OBJ, STL, PLY, FBX, DICOM, NIfTI) : non lus. Ils doivent être convertis en GLB avant import.

## 2. Cas A : scan 3D vers GLB pour l'onglet Avatar

1. **Acquisition** : une capture propre, sans mouvement, éclairage uniforme. Pour la photogrammétrie, 50 à 150
   photos couvrant toute la tête. Pour un scanner 3D, suivre la notice du scanner.
2. **Reconstruction** : Meshroom, COLMAP, ou le logiciel du scanner. Exporter un maillage (OBJ ou PLY).
3. **Nettoyage** dans Blender (ou équivalent) :
   - supprimer les parties parasites (fond, épaules, cheveux flottants) ;
   - fermer les trous simples, appliquer les transformations (`Ctrl+A`) ;
   - remettre l'échelle en mètres (une tête réelle fait environ 0,20 à 0,25 m de large et 0,30 à 0,35 m de haut ;
     vérifier les dimensions dans Blender) ;
   - placer le centre au milieu de la tête, face vers **+Z**, haut vers **+Y** (Blender exporte en Z haut :
     l'export glTF convertit automatiquement, mais vérifier le résultat).
4. **Réduction** : viser moins de 50 000 triangles (`Decimate` ou `Remesh`). Une tête trop lourde ralentit l'onglet.
5. **Textures** : une seule image de texture par matériau si possible, 2048 px au maximum. Sans texture, la tête
   reste utilisable (couleur unie).
6. **Déformations (obligatoire pour la bouche)** : dans Blender, ajouter des **Shape Keys** sur le maillage du visage :
   - `jawOpen` : mâchoire ouverte, valeur 1 ;
   - `vowel_AA` : bouche ouverte en « a », valeur 1 ;
   - facultatif : `vowel_EE`, `vowel_OO`.
   Les noms sont exacts et sensibles à la casse. Ils doivent être sur le même maillage que le visage.
7. **Export** : File › Export › glTF 2.0, format **glTF Binary (.glb)**, « Include » : mesh, materials, textures ;
   compression **meshopt** ou aucune. **Ne pas** activer Draco. Cocher « Shape Keys » (morph targets).
   Choisir « +Y Up ».
8. **Nom de fichier** : sans espaces ni accents, par exemple `tete-perso.glb`.

## 3. Vérifications avant et après import

Avant l'import :
- valider le GLB avec le validateur glTF de Khronos (en local, hors ligne si possible), sans erreur bloquante ;
- vérifier dans Blender, après réimport, que les Shape Keys `jawOpen` et `vowel_AA` existent ;
- vérifier la taille du fichier (quelques Mo au plus).

Après import dans NEXUS (onglet Avatar, champ « Tête personnalisée (GLB) ») :
- le message doit être « Tête personnalisée chargée » et non « Avatar 3D non chargé » ;
- le bouton de test des déformations doit faire bouger la bouche ;
- la tête doit être centrée et face à la caméra. Sinon, revoir l'orientation et l'échelle (étape 3).

Une seule tête peut être chargée par chargement de page. Recharger la page pour en choisir une autre.

## 4. Cas B : scan médical (DICOM ou NIfTI)

**Avertissement** : un examen médical est une donnée de santé. Ne pas le mettre dans le dépôt, ni dans un
message, ni dans un service en ligne. Travailler en local.

1. **Anonymisation avant toute autre étape** :
   - supprimer les métadonnées identifiantes DICOM : `PatientName`, `PatientID`, `PatientBirthDate`, `PatientSex`
     si nécessaire, `AccessionNumber`, `InstitutionName`, `ReferringPhysicianName`, dates d'examen si nécessaire ;
   - utiliser le profil d'anonymisation du module DICOM de 3D Slicer, ou `dcmodify` / `pydicom` avec une liste explicite ;
   - vérifier qu'aucune donnée identifiante ne reste (les images elles-mêmes peuvent porter du texte incrusté
     et doivent être contrôlées) ;
   - pour un visage, un rendu 3D de tête peut permettre une identification : la dépersonnalisation doit en tenir compte.
2. **Conversion** : charger la série dans 3D Slicer. Segmenter la peau ou l'os (seuil, puis « Segment Editor »).
3. **Surface** : exporter la segmentation en modèle (STL ou OBJ) depuis 3D Slicer.
4. **Passer à la section 2** à partir de l'étape 3 (nettoyage et échelle en mètres). Les coupes d'un CT sont en
   millimètres : vérifier l'échelle après conversion.

NEXUS ne traite pas les coupes, ni les images DICOM, ni les fichiers NIfTI.

## 5. Limites

- NEXUS est une application locale dans le navigateur : pas de conversion de formats médicaux, pas d'envoi de données.
- Pas de voix dans cette version : la tête ne parle pas, les lèvres sont réglées à la main (`jawOpen`, `vowel_AA`).
- Pas d'animation décorative. La scène n'est redessinée que lorsqu'elle change.
- Le GLB est chargé dans un seul maillage à déformations : les autres maillages ne sont pas animés.
- La fiche ne dit rien de la qualité d'un scan : une tête mal reconstruite donne une tête déformée.
- Les liens d'origine des modèles (licences, provenance) doivent être consignés dans un `NOTICE.md` à côté du fichier, comme pour `assets/avatar/`.

## 6. Résumé pour une IA

1. Demander ou déduire le cas (A : maillage 3D ; B : DICOM/NIfTI).
2. Cas B : anonymiser, puis segmenter et exporter une surface, sans quitter la machine locale.
3. Cas A : nettoyer, mettre en mètres, face vers +Z, haut +Y, réduire à moins de 50 000 triangles.
4. Ajouter les Shape Keys `jawOpen` et `vowel_AA`.
5. Exporter en GLB sans Draco.
6. Contrôler : validateur glTF, puis import dans l'onglet Avatar et test des déformations.
