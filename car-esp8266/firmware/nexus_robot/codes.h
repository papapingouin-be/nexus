// Codes d'accès dérivés de l'adresse MAC de l'ESP8266.
// Module pur (sans Arduino) : testable sur ordinateur.
#pragma once
#include <stdint.h>
#include <stddef.h>

const uint8_t CODE_LONGUEUR = 6;

// Écrit dans out (7 octets minimum) le code du rôle donné ("eleve" ou "prof").
// Le même ESP donne toujours le même code ; deux ESP ont des codes différents.
void code_derive(const uint8_t mac[6], const char* role, char out[CODE_LONGUEUR + 1]);

// Compare une saisie à un code attendu. Insensible à la casse ; espaces et tirets ignorés.
bool code_egal(const char* saisi, const char* attendu);

// Nom du point d'accès par défaut : "ROBOT_" suivi des 6 hexadécimaux de la MAC (3 derniers octets).
void nom_reseau_defaut(const uint8_t mac[6], char out[16]);
