// Wi-Fi : point d'accès ROBOT_xxxxxx par défaut, ou client DHCP d'un réseau existant.
#pragma once
#include <Arduino.h>

enum Lien : uint8_t { L_AP, L_ESSAI, L_CLIENT };

struct Liaison {
  Lien lien;
  bool apOuvert;
  char adresse[16];     // adresse IP sur le réseau rejoint
  char local[24];       // nom mDNS : robot-xxxxxx.local
  char erreur[80];      // dernière connexion manquée
};
extern Liaison liaison;
extern char nomReseau[16];

void liaison_preparer();
void liaison_suivre();

// Essaie un réseau en gardant le point d'accès ouvert : l'adresse obtenue s'affiche sur la page.
// Le réseau n'est retenu que si la connexion réussit.
void liaison_essayer(const char* ssid, const char* passe);
// Revient au point d'accès, au prochain passage dans loop().
void liaison_point_acces();
