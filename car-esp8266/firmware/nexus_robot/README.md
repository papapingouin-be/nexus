# nexus_robot : firmware ESP8266, version 2

Voiture à deux LDR, banc de mesure et acquisition, pilotés par une page que la carte sert elle-même. Aucun fichier à copier sur la carte : la page est dans le sketch.

Aperçu sans robot : `docs/robot-esp-apercu.html`. C'est la même page, reliée au même firmware compilé en WebAssembly, avec la voiture et la piste de RobotLab.

## Installer

1. IDE Arduino, cartes « esp8266 » (cœur 3.x), carte **LOLIN(WEMOS) D1 R2 & mini** ou **NodeMCU 1.0**.
2. Flash Size : **4MB (FS:2MB OTA:~1019KB)**. Sans zone FS, les cerveaux et les séries ne survivent pas à une coupure.
3. Ouvrir `nexus_robot.ino`, téléverser. Aucune bibliothèque à ajouter.
4. Rejoindre le Wi-Fi `ROBOT_xxxxxx` (6 derniers caractères de la MAC). La page s'ouvre d'elle-même, sinon `http://192.168.4.1/`.
5. Le premier écran affiche les deux codes. Ils sont aussi sur le port série, à 115200 bauds.

D3 relié à GND pendant 5 s : retour aux réglages d'usine, les codes s'affichent à nouveau.

## Cerveaux

Le cycle dure 50 ms, comme dans RobotLab. La main passe toujours devant le cerveau, qui reprend quand elle lâche.

| Cerveau | Origine | Contenu |
|---|---|---|
| Manette | page | propulsion proportionnelle, direction à ressort |
| Blocs | éditeur de la page, `robot-program-v3.json` ou `robot-blockly.json` | même calcul que `RobotBlocks.evaluate()` |
| Séquence | texte, une instruction par ligne | mouvements minutés, `repeter`, appel des autres cerveaux ; syntaxe dans `sequence.h` |
| Réseau PPO | livré, ou `robot-policy-v2.json` de RobotLab | PPO ou neuroévolution, jusqu'à 32 neurones cachés |
| Voisins | exemples montrés à la manette | 9 plus proches voisins ; s'arrête devant une situation inconnue et attend qu'on la lui montre |
| Appris ici | les mêmes exemples | réseau 4-8-9 (121 poids) entraîné sur l'ESP en 60 époques, courbe d'erreur en direct |

« Ralentir quand il hésite » réduit la propulsion, jusqu'à la moitié, quand la confiance passe sous 60 %.

Un réseau RobotLab à trois capteurs demande la vitesse de roue : LDR de roue sur A0, à activer dans l'onglet Professeur.

## Banc

- A0 de 20 à 200 échantillons par seconde. Avec le Wi-Fi actif, l'ESP8266 ne renouvelle la mesure que toutes les 5 ms : les signaux au-delà de 100 Hz ne sont pas mesurables.
- Moyenne, valeur efficace, crête à crête, fréquence, facteur de crête, sur des fenêtres de 128 échantillons.
- Détecteur d'anomalie : apprend moyenne et écart-type du fonctionnement normal, puis affiche l'écart en σ et la grandeur en cause.
- Reconnaissance de signaux : 9 au plus, montrés puis reconnus par voisins ou petit réseau.
- Quatre sorties PWM minutées, 10 s au plus.

## Acquisition

Une ligne toutes les 50 ms à 10 min dans la mémoire flash, sans que la page reste ouverte. Colonnes : `t_ms,lum_gauche,lum_droite,commande_direction,commande_traction,a0_mv`. Les cinq premières sont celles de l'étape 1 ; les commandes sont en % (direction positive = droite).

## Sécurité de conduite

- STOP arrête tout, sans code, depuis n'importe quel appareil relié.
- Un seul conducteur à la fois ; le professeur donne ou reprend le volant et peut bloquer les élèves.
- Sans nouvelle commande, la manette s'arrête après 0,6 s ; sans contact avec la page, un cerveau s'arrête après 5 s.

## API

Paramètres communs : `c` (code), `i` (identifiant de l'appareil, hexadécimal), `nom`.

| Route | Droit | Rôle |
|---|---|---|
| `GET /api/etat` | libre | réglages, cerveaux, Wi-Fi |
| `GET /api/flux?depuis=n&a=n` | libre | échantillons depuis le numéro n, décision, A0 |
| `GET /api/reseau`, `/api/ia`, `/api/blocs`, `/api/sequence` | libre | contenu des cerveaux |
| `GET /api/csv`, `/api/acquisition.csv` | libre | 12,8 dernières secondes ; série longue |
| `POST /api/stop` | libre | arrêt |
| `POST /api/commande?m1&m2` | volant | commande en %, à répéter |
| `POST /api/cerveau?quoi=` | volant | manuel, blocs, sequence, reseau, voisins, appris |
| `POST /api/charger?quoi=` | volant | reseau, blocs, sequence, livre ; texte dans le corps |
| `POST /api/ia?faire=` | volant | montrer, entrainer, vider, normal |
| `POST /api/etalonner?faire=`, `/api/sortie`, `/api/acquisition?faire=` | volant | étalonnage, banc, série |
| `POST /api/volant` | élève | prendre, lâcher ; le professeur donne |
| `POST /api/reglage?cle&v`, `GET /api/scan`, `POST /api/wifi` | professeur | réglages, Wi-Fi |

## Fichiers

`robot` (état et cycle), `materiel` (broches), `api` (HTTP), `liaison` (Wi-Fi), `stockage`. Modules sans Arduino : `politique`, `programme`, `sequence`, `ia`, `etalonnage`, `signal_a0`, `codes`. Produits par `outils/construire.mjs`, à ne pas modifier : `page.h` (depuis `page/`), `ppo_livre.h`.

## Ce qui est vérifié, ce qui ne l'est pas

Résultats obtenus avec le vrai sketch compilé en WebAssembly et la voiture simulée de RobotLab :

- réseau : 21 415 décisions identiques à RobotLab ; blocs : 29 620 évaluations identiques ;
- réseau PPO livré : 18 tours sur 20 ;
- petit réseau entraîné sur l'ESP après 4 tours montrés : 27 tours sur 30 ; voisins, avec une aide au plus par tour : 26 sur 30.

Le réseau PPO dépend d'une mesure fraîche : avec 50 ms de retard sur les capteurs, il ne finit aucun tour. Le firmware décide donc dès que les deux LDR ont répondu.

Pas encore fait : compilation avec le vrai cœur ESP8266 et essai sur une carte. Les durées de calcul affichées par la page sont mesurées par la carte elle-même ; aucune n'est annoncée ici. Mémoire statique du firmware, estimée hors bibliothèques : environ 20 ko.
