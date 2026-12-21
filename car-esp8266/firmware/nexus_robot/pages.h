// Page web du robot (servie depuis la mémoire flash de l'ESP8266).
// Palette et typographie reprises de NEXUS (modèles et moteurs).
#pragma once
#include <pgmspace.h>

const char PAGE_HTML[] PROGMEM = R"HTML(<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>NEXUS robot</title>
<style>
:root{--bg:#060b12;--panel:#0b141f;--ligne:#1b2a3b;--texte:#d8e4f0;--doux:#7d91a8;
--cyan:#47dfff;--violet:#bb98ff;--ambre:#ffbd66;--menthe:#57e7b5;--bleu:#68bdff;--rouge:#ff7a7a}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--texte);font:15px "Segoe UI",system-ui,sans-serif}
header{display:flex;align-items:center;gap:16px;padding:14px 20px;border-bottom:1px solid var(--ligne);flex-wrap:wrap}
header h1{font-size:18px;margin:0;color:var(--cyan);letter-spacing:.04em}
header .etat{margin-left:auto;font:13px Consolas,monospace;color:var(--doux)}
nav{display:flex;gap:4px;padding:0 20px;border-bottom:1px solid var(--ligne);flex-wrap:wrap}
nav button{background:none;border:0;color:var(--doux);padding:12px 14px;cursor:pointer;font:inherit;border-bottom:2px solid transparent}
nav button.actif{color:var(--cyan);border-bottom-color:var(--cyan)}
main{padding:20px;max-width:980px}
section.onglet{display:none}
section.onglet.actif{display:block}
.carte{background:var(--panel);border:1px solid var(--ligne);border-radius:10px;padding:16px;margin-bottom:16px}
.carte h2{font-size:14px;margin:0 0 12px;color:var(--violet);text-transform:uppercase;letter-spacing:.08em}
.grille{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
.mesure{font:24px Consolas,monospace;color:var(--menthe)}
.libelle{font-size:12px;color:var(--doux)}
.pave{display:grid;grid-template-columns:repeat(3,96px);gap:10px;justify-content:center;margin:8px 0}
button.cmd,button.bouton{background:#10202f;color:var(--texte);border:1px solid var(--ligne);border-radius:8px;padding:12px;cursor:pointer;font:inherit;min-height:48px}
button.cmd:hover,button.bouton:hover{border-color:var(--cyan)}
button.principal{background:var(--cyan);color:#041018;border-color:var(--cyan);font-weight:600}
button.danger{border-color:var(--rouge);color:var(--rouge)}
button:disabled{opacity:.4;cursor:not-allowed}
input,select,textarea{background:#08111b;color:var(--texte);border:1px solid var(--ligne);border-radius:6px;padding:8px;font:inherit}
input.code{font:22px Consolas,monospace;letter-spacing:.3em;text-transform:uppercase;width:220px;text-align:center}
textarea{width:100%;min-height:240px;font:14px Consolas,monospace}
.palette{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.palette button{border-color:var(--violet);color:var(--violet)}
.ligne{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px}
.note{font-size:13px;color:var(--doux);margin:8px 0 0}
.msg{min-height:20px;font-size:14px;margin-top:10px}
.msg.ok{color:var(--menthe)}
.msg.ko{color:var(--rouge)}
.badge{display:inline-block;padding:3px 10px;border-radius:99px;border:1px solid var(--ligne);font-size:13px}
.badge.eleve{color:var(--bleu);border-color:var(--bleu)}
.badge.prof{color:var(--ambre);border-color:var(--ambre)}
</style>
</head>
<body>
<header>
  <h1>NEXUS robot</h1>
  <span class="badge" id="badgeRole">non connecté</span>
  <span class="etat" id="etat">connexion…</span>
</header>
<nav>
  <button data-onglet="robot" class="actif">Robot</button>
  <button data-onglet="codebloc">Codebloc</button>
  <button data-onglet="code">Code</button>
  <button data-onglet="reseau">Réseau entraîné</button>
  <button data-onglet="donnees">Données</button>
  <button data-onglet="prof">Professeur</button>
</nav>
<main>

<section id="robot" class="onglet actif">
  <div class="carte">
    <h2>Commandes</h2>
    <p class="note">Maintenir un bouton pour rouler, relâcher pour freiner. Sans code valide, rien ne bouge.</p>
    <div class="pave">
      <span></span>
      <button class="cmd" data-a="avancer">▲ Avancer</button>
      <span></span>
      <button class="cmd" data-a="gauche">◀ Gauche</button>
      <button class="cmd danger" data-a="stop">■ Stop</button>
      <button class="cmd" data-a="droite">Droite ▶</button>
      <span></span>
      <button class="cmd" data-a="reculer">▼ Reculer</button>
      <span></span>
    </div>
    <div class="ligne">
      <button class="bouton" data-a="centrer">Centrer la direction</button>
      <button class="bouton" data-a="freiner">Freiner</button>
    </div>
    <p class="msg" id="msgRobot"></p>
  </div>
  <div class="carte">
    <h2>Capteurs en direct</h2>
    <div class="grille">
      <div><div class="libelle">Lumière gauche (µs)</div><div class="mesure" id="mGauche">–</div></div>
      <div><div class="libelle">Lumière droite (µs)</div><div class="mesure" id="mDroite">–</div></div>
      <div><div class="libelle">Traction</div><div class="mesure" id="mTraction">–</div></div>
      <div><div class="libelle">Direction</div><div class="mesure" id="mDirection">–</div></div>
    </div>
    <p class="note">Plus la valeur est haute, plus il fait sombre.</p>
  </div>
</section>

<section id="codebloc" class="onglet">
  <div class="carte">
    <h2>Programme codebloc</h2>
    <p class="note">Ajouter des blocs, puis envoyer le programme et le lancer. Fin de programme = arrêt des moteurs.</p>
    <div class="palette">
      <button class="bouton" data-bloc="avancer 500">Avancer</button>
      <button class="bouton" data-bloc="reculer 500">Reculer</button>
      <button class="bouton" data-bloc="gauche 400">Gauche</button>
      <button class="bouton" data-bloc="droite 400">Droite</button>
      <button class="bouton" data-bloc="centrer">Centrer</button>
      <button class="bouton" data-bloc="freiner 300">Freiner</button>
      <button class="bouton" data-bloc="attendre 500">Attendre</button>
      <button class="bouton" data-bloc="auto 4000">Pilotage réseau</button>
      <button class="bouton" data-bloc="repeter 2">Répéter ×2</button>
      <button class="bouton" data-bloc="fin">Fin de répétition</button>
    </div>
    <textarea id="programme" spellcheck="false" placeholder="avancer 800&#10;attendre 300"></textarea>
    <div class="ligne">
      <button class="bouton" id="exemple">Exemple : trajectoire en S</button>
      <button class="bouton" id="envoyerProg">Envoyer</button>
      <button class="bouton principal" id="lancerProg">Lancer</button>
      <button class="bouton danger" id="arreterProg">Arrêter</button>
    </div>
    <p class="msg" id="msgProg"></p>
  </div>
</section>

<section id="code" class="onglet">
  <div class="carte">
    <h2>Code d'accès</h2>
    <p class="note">Le code à 6 caractères est donné par le professeur. Il est mémorisé sur cet appareil.</p>
    <div class="ligne">
      <input class="code" id="saisieCode" maxlength="8" autocomplete="off" placeholder="XXXXXX">
      <button class="bouton principal" id="validerCode">Valider</button>
    </div>
    <p class="msg" id="msgCode"></p>
  </div>
</section>

<section id="reseau" class="onglet">
  <div class="carte">
    <h2>Réseau entraîné</h2>
    <p class="note">Fichier texte produit par NEXUS (format NX-RESEAU 1). Réservé au professeur. Une fois chargé, l'élève peut activer le pilotage automatique.</p>
    <div class="ligne">
      <input type="file" id="fichierReseau" accept=".txt,.nxreseau,text/plain">
      <button class="bouton" id="envoyerReseau">Charger sur le robot</button>
    </div>
    <div class="ligne">
      <button class="bouton principal" id="autoOn">Activer le pilotage</button>
      <button class="bouton danger" id="autoOff">Désactiver</button>
    </div>
    <p class="msg" id="msgReseau"></p>
  </div>
</section>

<section id="donnees" class="onglet">
  <div class="carte">
    <h2>Mesures enregistrées</h2>
    <p class="note">Le robot garde environ 25 s de mesures à 20 Hz. Le fichier CSV a l'en-tête t_ms, lum_gauche, lum_droite, commande_direction, commande_traction (−1, 0, 1).</p>
    <div class="ligne">
      <a class="bouton principal" href="/api/csv" style="text-decoration:none;display:inline-block;line-height:24px">Télécharger le CSV</a>
      <button class="bouton" id="effacerCsv">Effacer</button>
    </div>
    <p class="msg" id="msgDonnees"></p>
  </div>
</section>

<section id="prof" class="onglet">
  <div class="carte">
    <h2>Profil du robot</h2>
    <p class="note">Voiture : tout est permis. Banc : chaque commande manuelle a une durée. Acquisition : mesures seules, moteurs désactivés.</p>
    <div class="ligne">
      <select id="profil">
        <option value="voiture">Voiture</option>
        <option value="banc">Banc de mesure</option>
        <option value="acquisition">Acquisition</option>
      </select>
      <button class="bouton" id="envoyerProfil">Appliquer</button>
    </div>
  </div>
  <div class="carte">
    <h2>Connexion Wi-Fi</h2>
    <p class="note">Point d'accès : le robot crée son réseau ROBOT_ suivi de 6 caractères de sa MAC. Client : le robot rejoint un réseau existant (DHCP). Le robot redémarre après enregistrement.</p>
    <div class="ligne">
      <select id="wifiMode"><option value="ap">Point d'accès</option><option value="client">Client DHCP</option></select>
      <input id="wifiSsid" placeholder="Nom du réseau (client)" maxlength="32">
      <input id="wifiPass" type="password" placeholder="Mot de passe" maxlength="63">
      <button class="bouton principal" id="envoyerWifi">Enregistrer</button>
    </div>
    <p class="msg" id="msgProf"></p>
  </div>
</section>

</main>
<script>
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var code = localStorage.getItem('nexus-robot-code') || '';
  var role = 0;

  function msg(id, texte, ok){ var e=$(id); e.textContent=texte; e.className='msg '+(ok?'ok':'ko'); }

  function api(chemin, corps, formulaire){
    var url = new URL(chemin, location.origin);
    if (code && !url.searchParams.has('c')) url.searchParams.set('c', code);
    var options = corps === undefined ? {} : {method:'POST', body:corps,
      headers:{'Content-Type': formulaire ? 'application/x-www-form-urlencoded' : 'text/plain'}};
    return fetch(url, options).then(function(r){
      return r.text().then(function(t){
        var j = null; try { j = JSON.parse(t); } catch(e){}
        if (!r.ok) throw new Error((j && j.erreur) || ('erreur ' + r.status));
        return j || {};
      });
    });
  }

  function majRole(){
    var b = $('badgeRole');
    if (role === 2){ b.textContent='professeur'; b.className='badge prof'; }
    else if (role === 1){ b.textContent='élève'; b.className='badge eleve'; }
    else { b.textContent='non connecté'; b.className='badge'; }
    var prof = role === 2;
    ['envoyerReseau','autoOn','autoOff','envoyerProfil','envoyerWifi'].forEach(function(id){ $(id).disabled = !prof && id.indexOf('auto')<0; });
  }

  // Onglets
  document.querySelectorAll('nav button').forEach(function(b){
    b.onclick = function(){
      document.querySelectorAll('nav button').forEach(function(x){ x.classList.remove('actif'); });
      document.querySelectorAll('section.onglet').forEach(function(x){ x.classList.remove('actif'); });
      b.classList.add('actif');
      $(b.dataset.onglet).classList.add('actif');
    };
  });

  // Mesures en direct
  function rafraichir(){
    api('/api/mesures').then(function(m){
      $('mGauche').textContent = m.gauche;
      $('mDroite').textContent = m.droite;
      $('mTraction').textContent = m.traction > 0 ? 'avant' : (m.traction < 0 ? 'arrière' : 'arrêt');
      $('mDirection').textContent = m.direction < 0 ? 'gauche' : (m.direction > 0 ? 'droite' : 'centre');
      $('etat').textContent = 'profil ' + m.profil + (m.execution ? ' · programme ' + m.pas + '/' + m.pasTotal : '') + (m.auto ? ' · réseau actif' : '');
      if (m.role !== role){ role = m.role; majRole(); }
    }).catch(function(){ $('etat').textContent = 'robot injoignable'; });
  }
  setInterval(rafraichir, 400);
  rafraichir();

  // Pavé de commandes : maintenir pour rouler, relâcher pour freiner
  var timer = null;
  document.querySelectorAll('button.cmd').forEach(function(b){
    var a = b.dataset.a;
    function envoyer(){ api('/api/cmd?a=' + a).then(function(){ msg('msgRobot', '', true); }).catch(function(e){ msg('msgRobot', e.message, false); }); }
    b.onpointerdown = function(e){
      e.preventDefault();
      if (a === 'stop'){ api('/api/stop').catch(function(){}); return; }
      envoyer();
      clearInterval(timer);
      timer = setInterval(envoyer, 400);
    };
    var fin = function(){
      if (a === 'stop') return;
      clearInterval(timer); timer = null;
      api('/api/cmd?a=stop').catch(function(){});
    };
    b.onpointerup = fin; b.onpointerleave = fin; b.onpointercancel = fin;
  });
  document.querySelectorAll('button.bouton[data-a]').forEach(function(b){
    b.onclick = function(){ api('/api/cmd?a=' + b.dataset.a + (b.dataset.a==='freiner' ? '&ms=300' : '')).then(function(){ msg('msgRobot','',true); }).catch(function(e){ msg('msgRobot', e.message, false); }); };
  });

  // Codebloc
  var prog = $('programme');
  document.querySelectorAll('[data-bloc]').forEach(function(b){
    b.onclick = function(){ prog.value = (prog.value ? prog.value.replace(/\n*$/, '\n') : '') + b.dataset.bloc + '\n'; };
  });
  $('exemple').onclick = function(){
    prog.value = 'avancer 800\ngauche 400\ncentrer\navancer 800\ndroite 400\ncentrer\nfreiner 200\n';
  };
  $('envoyerProg').onclick = function(){
    api('/api/programme', prog.value).then(function(j){ msg('msgProg', 'Programme envoyé : ' + j.pas + ' pas.', true); })
      .catch(function(e){ msg('msgProg', e.message, false); });
  };
  $('lancerProg').onclick = function(){
    api('/api/programme/lancer').then(function(){ msg('msgProg', 'Programme lancé.', true); })
      .catch(function(e){ msg('msgProg', e.message, false); });
  };
  $('arreterProg').onclick = function(){
    api('/api/programme/arreter').then(function(){ msg('msgProg', 'Arrêt demandé.', true); })
      .catch(function(e){ msg('msgProg', e.message, false); });
  };

  // Code d'accès
  $('saisieCode').value = code;
  $('validerCode').onclick = function(){
    var saisie = $('saisieCode').value.trim();
    var ancien = code;
    code = saisie;
    api('/api/mesures').then(function(m){
      if (m.role === 0){ code = ancien; msg('msgCode', 'Code non reconnu.', false); return; }
      localStorage.setItem('nexus-robot-code', code);
      role = m.role; majRole();
      msg('msgCode', m.role === 2 ? 'Connecté en professeur.' : 'Connecté en élève.', true);
    }).catch(function(e){ code = ancien; msg('msgCode', e.message, false); });
  };

  // Réseau entraîné
  $('envoyerReseau').onclick = function(){
    var f = $('fichierReseau').files[0];
    if (!f){ msg('msgReseau', 'Choisir un fichier.', false); return; }
    f.text().then(function(t){ return api('/api/reseau', t); })
      .then(function(){ msg('msgReseau', 'Réseau chargé.', true); })
      .catch(function(e){ msg('msgReseau', e.message, false); });
  };
  $('autoOn').onclick = function(){
    api('/api/reseau/auto?on=1').then(function(){ msg('msgReseau', 'Pilotage réseau activé.', true); })
      .catch(function(e){ msg('msgReseau', e.message, false); });
  };
  $('autoOff').onclick = function(){
    api('/api/reseau/auto?on=0').then(function(){ msg('msgReseau', 'Pilotage désactivé.', true); })
      .catch(function(e){ msg('msgReseau', e.message, false); });
  };

  // Données
  $('effacerCsv').onclick = function(){
    api('/api/csv/effacer').then(function(){ msg('msgDonnees', 'Mesures effacées.', true); })
      .catch(function(e){ msg('msgDonnees', e.message, false); });
  };

  // Professeur
  $('envoyerProfil').onclick = function(){
    api('/api/profil?v=' + $('profil').value).then(function(j){ msg('msgProf', 'Profil : ' + j.profil, true); })
      .catch(function(e){ msg('msgProf', e.message, false); });
  };
  $('envoyerWifi').onclick = function(){
    var corps = new URLSearchParams({mode:$('wifiMode').value, ssid:$('wifiSsid').value, pass:$('wifiPass').value});
    api('/api/wifi', corps.toString(), true).then(function(){ msg('msgProf', 'Enregistré. Le robot redémarre.', true); })
      .catch(function(e){ msg('msgProf', e.message, false); });
  };
})();
</script>
</body>
</html>
)HTML";
