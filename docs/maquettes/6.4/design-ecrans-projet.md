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

**B2 · Rejeu schématique reconstruit (3D)** — choix de Lo : « Schéma reconstruit d'abord ».
- Le firmware actuel ne journalise ni position ni cap. Le rejeu n'est donc pas une trajectoire mesurée.
- Le véhicule schématique est reconstruit à partir de `commande_direction` et `commande_traction` : direction, sens de traction, freinage.
- Chaque image est étiquetée **ILL** et le titre de l'écran porte la mention « reconstruit à partir des commandes, position non mesurée ».
- Étape ultérieure, hors de ce lot : une position réelle, qui demande d'ajouter un champ au CSV et de modifier le firmware.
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

Source : message de Lo dans le fil projet (14:58 UTC, 20 décembre). Première version prévue pour l'avatar de Lo lui-même (visage et voix de Lo), pas celui de Noé.

### 5.1 Maquette de l'onglet

```
┌────────────────────────────────────────┐
│ Nexus / Avatar                   [⚙]  │
├────────────────────────────────────────┤
│              AVATAR 3D                 │
│           Visage animé                 │
├────────────────────────────────────────┤
│ Historique du chat                     │
│ Vous : Bonjour                         │
│ IA   : Bonjour, comment vas-tu ?       │
├────────────────────────────────────────┤
│ Écrire un message...    [🎙] [Envoyer] │
└────────────────────────────────────────┘
```

- Haut : avatar 3D cadré sur le visage, animé pendant la lecture audio réelle.
- Bas : conversation textuelle, saisie et envoi.
- ⚙ ouvre une fenêtre popup, sans quitter le chat.
- Le texte reste visible même si la sortie vocale est désactivée.
- Bouton d'arrêt de la parole.
- Microphone facultatif, via la reconnaissance vocale de Nexus si elle est disponible.

### 5.2 Configuration (popup ⚙)

| Paramètre | Fonction | Source / état |
|---|---|---|
| Modèle IA | Choix parmi les modèles déjà disponibles dans Nexus | Réutilisation |
| Avatar | Import ou sélection d'un fichier GLB | À préparer |
| Moteur vocal | TTS disponible et compatible | À valider |
| Profil vocal | Sélection ou import, propre au moteur TTS | À valider |
| Langue | Français par défaut | — |
| Sortie audio | Activer / désactiver, volume, vitesse si supportée | — |
| Synchronisation labiale | Activer / désactiver, intensité | — |
| Animation | Clignements et mouvements légers de la tête, facultatifs | — |

Les réglages sont mémorisés localement, avec le système de stockage de Nexus.

### 5.3 Chaîne de traitement

Message utilisateur → moteur LLM existant de Nexus → (a) affichage texte dans le chat ; (b) synthèse vocale locale avec le profil sélectionné → lecture audio → analyse audio / visèmes → déformations du GLB → rendu Three.js.

Les mouvements suivent l'audio effectivement lu, pas le rythme de génération du texte. Au repos, le visage reprend une expression neutre.

### 5.4 Composants et état

| Composant | Solution envisagée | État |
|---|---|---|
| Réponse textuelle | Modèles ONNX déjà dans Nexus | Réutilisation |
| Modèle 3D | Fichier GLB avec textures | Format et structure du fichier d'origine inconnus |
| Déformations du visage | Shape keys / morph targets (Blender) | À créer si absentes |
| Profil vocal | Outil de clonage vocal (Voicebox ou autre) | Outil et format exportable à identifier |
| Synthèse vocale | TTS local compatible avec le profil et le navigateur | À valider ; ne pas supposer la compatibilité Voicebox → Kokoro |
| Analyse audio / lèvres | HeadAudio ou équivalent | À tester |
| Rendu 3D | Three.js / WebGL | À ajouter |
| Reconnaissance vocale | Whisper ONNX existant, si disponible | Facultatif |

Références indiquées par Lo : Three.js, HeadAudio, TalkingHead (alternative complète, rig requis). Ce sont des candidats, pas des intégrations existantes.

### 5.5 États de l'onglet

- Avatar absent ou GLB non chargé : visage remplacé par un message ; le chat reste utilisable.
- TTS indisponible ou profil non compatible : voix TTS standard locale en repli. Le clonage n'est pas présenté comme fonctionnel tant qu'il n'est pas validé.
- Parole en cours : lèvres synchronisées sur l'audio ; bouton d'arrêt actif.
- Parole arrêtée : retour à l'expression neutre.

### 5.6 Découpage proposé (ordre de Lo)

1. Onglet Avatar, chat et popup ⚙ ; vérifier la réutilisation du LLM de Nexus.
2. Chargement du GLB, affichage de la tête sans animation.
3. Déformations testées avec des commandes manuelles.
4. Lecture d'un audio local avec synchronisation des lèvres.
5. TTS local branché sur les réponses.
6. Voix personnalisée validée séparément en français, puis profil intégré.
7. Yeux et tête, si utile.

### 5.7 Critères de validation (liste de Lo)

- Réponse textuelle visible dans le chat, en utilisant les modèles configurés.
- Parole prononcée, lèvres synchronisées ; immobilité à la fin de la parole.
- Changement de modèle 3D et de voix sans modifier le code.
- Chat utilisable si TTS ou avatar indisponible.
- Aucun service supplémentaire pour le fonctionnement local.
- Voix personnalisée en français validée séparément.
- Mémoire et stabilité testées sur les appareils cibles.

### 5.8 Décisions ouvertes (côté Lo)

Format et structure du modèle 3D d'origine ; logiciel de clonage vocal déjà utilisé ; moteur TTS personnalisé exécutable localement dans le navigateur.

## 6. Deux écrans séparés (demande de Lo)

Lo ne peut suivre que si les deux parties sont séparées : **deux onglets ou deux fenêtres** du même NEXUS.

### 6.1 Répartition

- **Écran 1 · Voiture et entraînement** : A (import), B (atelier, rejeu schématique, retour du modèle), C (état capteurs et moteurs).
- **Écran 2 · Avatar** : D (chat, avatar 3D, popup ⚙).

### 6.2 Partage des données (proposition, non codée)

Deux mécanismes, chacun pour un usage :

1. **Stockage partagé (IndexedDB, déjà utilisé par Nexus)** : essais importés, modèle entraîné, réglages. Les deux onglets lisent la même base ; rien n'est perdu au rechargement. Pas de serveur.
2. **BroadcastChannel (canal du navigateur, même origine)** : événements en direct, comme la réponse texte de l'avatar, la position du curseur de rejeu, l'état moteur. Fonctionne entre onglets et fenêtres de la même page, sans backend.

Point de vigilance : si le LLM est chargé dans chaque onglet, la mémoire est doublée. Proposition : le LLM vit dans l'écran Avatar (qui en a besoin pour répondre) ; l'écran 1 n'en charge pas. C'est un choix d'architecture à valider.

Repli : si `BroadcastChannel` n'est pas disponible, l'écran 2 relit IndexedDB à intervalle court, sans affichage en direct.

### 6.3 Questions liées

- **Q5 · LLM** : confirmer qu'il ne se charge que dans l'écran Avatar (recommandé) ou dans les deux.

## 7. Questions ouvertes

- **Q1 · Trajectoire** : **tranchée par Lo** : rejeu schématique reconstruit d'abord (B2). La position réelle viendra plus tard, sans date fixée.
- **Q2 · Avatar** : la spécification est reprise en section 5. Décisions ouvertes en 5.8 (format du GLB, outil de clonage, moteur TTS).
- **Q3 · Deux usages du CSV** : un CSV d'essai et un CSV de document doivent-ils rester distincts dans l'interface (recommandé) ?
- **Q4 · Source directe** : la lecture en direct du port série (Web Serial, navigateur Chromium seulement) est-elle voulue pour cette version, ou seul le fichier suffit ?

## 8. Hors périmètre de ce document

- Le scénario d'inspection de scan, en attente du chemin du dossier de scan.
- Tout code. Ce document ne modifie ni `src/` ni `dist/`.
