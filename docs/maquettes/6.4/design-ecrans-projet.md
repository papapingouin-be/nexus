# NEXUS 6.4 · Design des écrans du projet voiture ESP8266

Statut : **brouillon de design, aucun code écrit**. Version de base : `VERSION` 6.3 de la branche par défaut.
Sources utilisées : la référence visuelle « Modèles et moteurs » (`/mnt/project-files/nexus-6.0/reference/modeles-et-moteurs-lo.html`), les règles de Lo en mémoire projet (6.0, 6.2, 6.3), le dossier `car-esp8266/` (README, conception breadboard, firmware `etape1_csv.ino`).

Points non trouvés dans les sources : la **spécification de l'onglet Avatar** de Lo (aucun fichier du dépôt, du dossier projet ou de la mémoire n'en contient). La section 5 la laisse ouverte.

---

## 1. Règles communes (héritées de 6.0)

- Palette : fond `#060b12`, panneaux `#0b141f`, bordure `#223343`, texte `#c0cfde`, accents cyan `#47dfff` (action / donnée active), violet `#bb98ff` (modèle), ambre `#ffbd66` (attention, valeur estimée), menthe `#57e7b5` (OK / observé), bleu `#68bdff` (information).
- Polices : Segoe UI pour le texte, Consolas pour les valeurs et les identifiants.
- Mise en page : colonne gauche « Configuration » numérotée (01, 02…), zone droite de visualisation, pied de page avec une explication d'une ligne.
- Pas d'animation décorative. Une animation n'existe que pour un traitement réel (ex. lecture d'un essai qui avance dans le temps).
- Français uniquement dans l'interface.
- Étiquettes de provenance sur chaque valeur : **OBS** (mesurée : lue dans le fichier ou sur le port), **EST** (estimée), **ILL** (illustrative), **N.D.** (non accessible). Une grandeur absente (ex. courant moteur, absent du firmware) s'affiche **N.D.**, jamais 0.
- Une fonction non implémentée reste grisée, sans commande.

## 2. Écran A · Import des données

Deux entrées, une seule visible à la fois (sélecteur en haut) :

**A1 · Fichier CSV d'un essai**
- Format attendu, défini par le firmware (`etape1_csv.ino`) : en-tête `t_ms,lum_gauche,lum_droite,commande_direction,commande_traction`, une ligne par cycle de 50 ms.
- Aperçu des 10 premières lignes, nombre de lignes, durée (OBS, calculée depuis `t_ms`).
- Vérification de l'en-tête avec le détail des colonnes manquantes.

**A2 · Dossier projet**
- Convention du README : `donnees/YYYY-MM-DD_essai-NN.csv`. La liste des essais est lue dans le dossier choisi ; un essai qui ne respecte pas l'en-tête est listé « non conforme » et ne bloque pas les autres.
- Le dossier reste choisi via l'accès fichiers du navigateur ; rien n'est envoyé ailleurs.

**États**
- Vide : invitation à choisir un fichier ou un dossier.
- Lecture en cours : barre de progression réelle (octets lus).
- Reconnu : aperçu, durée, nombre de lignes, bouton « Ouvrir dans l'atelier ».
- Non conforme : colonnes manquantes ou en trop listées, aucune donnée importée.
- Dossier sans essai : message et chemin du dossier.

**Note de périmètre** : la 6.3 importe aussi des CSV comme **documents** (« colonne : valeur »). Les deux usages doivent être distingués visuellement (voir question Q3).

## 3. Écran B · Atelier d'entraînement et rejeu

Trois zones : configuration à gauche, rejeu 3D au centre, retour du modèle à droite.

**B1 · Configuration** (colonne 01 à 03)
- 01 Essai : sélection d'un ou plusieurs essais importés (A).
- 02 Entrées du modèle : `lum_gauche`, `lum_droite` (OBS). Sorties visées : `commande_direction`, `commande_traction`.
- 03 Entraînement : séparation 80/20 (fixe, comme en 6.3), nombre de passes, taille du modèle. Limite de 60 000 lignes affichée.
- Bouton « Entraîner » : grisé tant qu'aucun essai n'est chargé.

**B2 · Rejeu de la trajectoire (3D)** — **bloqué par une question de données** (Q1).
- Le firmware actuel ne journalise ni position ni cap : il n'existe aucune trajectoire réelle à rejouer en 3D.
- Option retenue pour la maquette, à valider : un véhicule schématique dont l'état (direction, traction, frein) est reconstruit à partir des commandes journalisées. Chaque image est étiquetée **ILL**, et l'écran dit en clair « position non mesurée ».
- Le rejeu 3D réel ne sera présenté que lorsqu'un champ de position existera dans le CSV.
- Contrôles : lecture / pause, curseur temporel, vitesse 0,5× / 1× / 2×. Pas de caméra animée.

**B3 · Retour du modèle**
- Courbe réelle, dans le temps, de la commande prédite et de la commande journalisée, pour chaque sortie.
- Métriques de validation : exactitude ou erreur moyenne sur les 20 % de test (OBS, calculées après entraînement).
- Lien vers le point du rejeu (curseur synchronisé avec B2).
- Mention permanente : « Modèle entraîné sur un essai : il ne généralise pas à d'autres conditions de lumière. » Le texte est à confirmer avec Lo.

**États**
- Aucun essai : zones B2 et B3 grisées avec la raison.
- Prêt : bouton Entraîner actif.
- Entraînement : progression réelle (passes effectuées / total). Annulable.
- Terminé : métriques OBS, courbe, curseur actif.
- Erreur : message et cause (ex. données vides après découpe).

## 4. Écran C · État de la voiture (capteurs et moteurs)

Deux sources, sélecteur : **Fichier** (rejeu d'un essai, OBS) et **Port série** (direct, à décider, Q4). Tant que Q4 n'est pas tranché, seule la source Fichier est active ; Port série est grisé avec sa raison.

**C1 · Capteurs de lumière**
- Deux courbes `lum_gauche` et `lum_droite` en µs (OBS). Légende : « plus haut = plus sombre », tel qu'écrit dans le firmware.
- Valeurs instantanées au curseur. Aucun seuil ni échelle en lux (non mesuré, N.D.).

**C2 · Moteurs**
- Quatre sorties (traction A/B, direction A/B) et leur état dérivé du tableau de pont H de la conception : sens 1, sens 2, freinage, arrêt libre.
- État affiché au curseur, avec le libellé exact de la conception.
- Courant, tension et température : **N.D.** (non journalisés).

**C3 · Historique des commandes**
- Bandes horizontales `commande_direction` et `commande_traction` dans le temps, alignées sur C1.

**États**
- Aucune donnée : écran vide avec invitation à importer (A).
- Fichier chargé : rejeu complet, curseur.
- Port série non disponible : grisé (Q4).
- Colonne absente ou valeur hors plage : signalée sur la ligne concernée, jamais masquée.

Note : le firmware étape 1 envoie `0` pour les deux commandes et ne pilote pas les moteurs. Dans les essais actuels, C2 n'affiche donc que « arrêt / freinage ». C'est exact, pas un défaut d'affichage.

## 5. Écran D · Onglet Avatar

**Non spécifié à ce stade.** La spécification de Lo n'est pas dans les sources accessibles. Ce design ne propose aucun contenu pour cet onglet.

À fournir par Lo : le rôle de l'avatar (représentation de la voiture, du modèle, ou de l'utilisateur ?), les états à montrer, les données qu'il lit, et s'il doit être animé (et sur quelle donnée réelle).

## 6. Questions ouvertes

- **Q1 · Trajectoire** : faut-il ajouter une position ou un cap au CSV (changement de format du firmware), ou se limiter à un rejeu schématique des commandes ? *Impact : architecture des données, firmware.*
- **Q2 · Avatar** : envoyer la spécification (fichier ou texte) pour compléter la section 5.
- **Q3 · Deux usages du CSV** : un CSV d'essai et un CSV de document doivent-ils rester distincts dans l'interface (recommandé) ?
- **Q4 · Source directe** : la lecture en direct du port série (Web Serial, navigateur Chromium seulement) est-elle voulue pour cette version, ou seul le fichier suffit ?

## 7. Hors périmètre de ce document

- Le scénario d'inspection de scan, en attente du chemin du dossier de scan.
- Tout code. Ce document ne modifie ni `src/` ni `dist/`.
