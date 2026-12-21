# nexus_robot : firmware ESP8266, version 1

Firmware de la voiture et du banc de mesure. Un seul sketch Arduino (`nexus_robot.ino`) et des modules purs (`codes`, `codebloc`, `reseau`), sans dépendance Arduino pour les modules.

## Démarrage

- Par défaut, l'ESP crée un point d'accès ouvert nommé `ROBOT_` suivi des 6 caractères hexadécimaux de sa MAC (ex. `ROBOT_123456`). Ouvrir `http://192.168.4.1/`.
- Le professeur peut passer en client DHCP (onglet Professeur). Si la connexion échoue pendant 15 s, le robot revient au point d'accès.
- Le moniteur série (115200 bauds) affiche le nom, l'adresse et les deux codes au démarrage.

## Codes d'accès

- **Code élève** : 6 caractères, dérivés de la MAC. Il permet de commander, lancer un programme, activer le pilotage réseau et lire les mesures.
- **Code professeur** : 6 caractères, dérivés de la MAC avec une autre graine. Il permet en plus de changer le profil, le Wi-Fi et de charger le réseau entraîné.
- Alphabet sans ambiguïtés (pas de 0/O, 1/I). Les codes ne changent pas tant que la carte n'est pas remplacée.
- La protection est le code : le point d'accès n'a pas de mot de passe.

## Profils

| Profil | Moteurs | Commande manuelle | Programme / réseau |
|---|---|---|---|
| voiture | oui | libre (arrêt si pas rafraîchie après 1,5 s) | oui |
| banc | oui | durée en ms obligatoire | oui |
| acquisition | non | refusée | refusés |

Les mesures sont toujours enregistrées (environ 25 s à 20 Hz) quel que soit le profil.

## Pages et API (code en paramètre `c`)

| Route | Droit | Rôle |
|---|---|---|
| `GET /` | libre | page élève/professeur |
| `GET /api/mesures` | libre | valeurs en direct, rôle reconnu |
| `GET /api/cmd?a=avancer&ms=500` | élève | commande manuelle (avancer, reculer, gauche, droite, freiner, centrer, stop) |
| `POST /api/programme` | élève | envoyer le texte codebloc |
| `GET /api/programme/lancer`, `/arreter` | élève | lancer ou arrêter |
| `POST /api/reseau` | professeur | charger un réseau entraîné (format `reseau.h`) |
| `GET /api/reseau/auto?on=1` | élève | pilotage par le réseau |
| `GET /api/profil?v=banc` | professeur | changer de profil |
| `POST /api/wifi` | professeur | mode point d'accès ou client, redémarrage |
| `GET /api/csv` | libre | CSV des mesures |
| `GET /api/csv/effacer` | élève | vider le tampon |

## Codebloc

Une instruction par ligne : `avancer`, `reculer`, `gauche`, `droite`, `freiner`, `centrer`, `stop`, `attendre`, `auto` (suivies d'une durée optionnelle en ms), `repeter N` ... `fin`. Le texte exact est décrit dans `codebloc.h`. Un mouvement garde son effet jusqu'à la prochaine instruction qui le change. Fin de programme = arrêt.

## Colonnes des commandes (CSV)

`commande_traction` et `commande_direction` valent -1, 0 ou 1 :
- traction : 1 avant, -1 arrière, 0 freinage ;
- direction : -1 gauche, 1 droite, 0 centre.

Cela tranche le codage laissé ouvert dans le document de reprise.

## Câblage

Voir `car-esp8266/HANDOFF-ESP.md` et `conception/conception-breadboard.md`. Le sens gauche/droite dépend du branchement du pont : si le robot tourne du mauvais côté, inverser les deux fils de la direction dans `appliquerMoteurs()`.

## Limites de cette version

- Non compilé avec le cœur ESP8266 réel ni testé sur carte. La logique pure est testée (voir `car-esp8266/tests/nexus_robot/`).
- La lecture des LDR bloque jusqu'à 100 ms par capteur : les intervalles de mesure ne sont pas parfaitement réguliers dans le noir.
- Pas de PWM : vitesse fixe, les moteurs tournent en tout-ou-rien.
- Le programme et le réseau sont en RAM : perdus au redémarrage. Seul le Wi-Fi et le profil sont en EEPROM.
- Pas encore d'export du réseau depuis NEXUS : le format est défini et lu par le firmware, l'entraînement reste dans NEXUS.
