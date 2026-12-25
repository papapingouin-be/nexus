// Accès direct au réseau et aux blocs du firmware, pour comparaison.test.mjs.
#include "politique.h"
#include "programme.h"
#include <string.h>
#include <emscripten.h>
static Politique P; static Memoire M; static Programme G; static char msg[96];
extern "C" {
EMSCRIPTEN_KEEPALIVE const char* pol_lire(const char* t){ return politique_lire(t,P,msg,96)?"":msg; }
EMSCRIPTEN_KEEPALIVE void mem_vider(){ memoire_vider(M);} 
EMSCRIPTEN_KEEPALIVE int pol_choisir(float g,float d,float v){ return politique_choisir(P,M,g,d,v,nullptr);} 
EMSCRIPTEN_KEEPALIVE void mem_pousser(float g,float d,float v,int m1,int m2){ Commande c={(int8_t)m1,(int8_t)m2}; memoire_pousser(M,g,d,v,c);} 
EMSCRIPTEN_KEEPALIVE const char* prog_lire(const char* t){ return programme_lire(t,G,msg,96)?"":msg; }
EMSCRIPTEN_KEEPALIVE int prog_exec(float g,float d,float v){ Commande c=programme_executer(G,g,d,v); return (c.m1+100)*1000+(c.m2+100);} 
}
